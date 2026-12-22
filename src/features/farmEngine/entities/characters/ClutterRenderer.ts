import type Phaser from "phaser";
import type { MachineState } from "features/game/lib/gameMachine";
import type { GameState } from "features/game/types/game";
import { isHelpComplete } from "features/game/types/monuments";
import { FARM_PEST } from "features/game/types/clutter";
import { ITEM_DETAILS } from "features/game/types/images";
import type { InventoryItemName } from "features/game/types/game";
import { CONFIG } from "lib/config";
import { queueImage, runLoader } from "../../core/assets";
import {
  artTexture,
  queueArt,
  resolveArtObject,
  type ArtObject,
} from "../../core/animated";
import { makeClickable } from "../../core/clickable";
import { gridToWorld, WORLD_TILE } from "../../core/coordinates";
import { DEPTHS } from "../../core/depths";
import { EntityRenderer } from "../EntityRenderer";
import { playActionSound } from "lib/utils/actionSounds";

/**
 * Visiting clutter [island/clutter/Clutter.tsx]: trash/dung/weed + pests on
 * the visited farm. 10-wide art centred in a 1×1 tile, pests painted below
 * garbage, everything above the entity band (the DOM's z 999999/99999999).
 * Click -> garbage.collected (local-only event; goes to the visitor's
 * inventory) then the FarmHelped modal when the farm's help is complete.
 *
 * The twinkle is the DOM's own sparkle2.gif (7×7, 16 frames) drawn 6 wide
 * at (7, 6) inside the tile, played from its converted strip.
 */

type Slice = {
  clutter: NonNullable<GameState["socialFarming"]>["clutter"];
  hasHelpedToday: boolean;
  visiting: boolean;
};

type Entry = {
  art: Phaser.GameObjects.Image;
  sparkle?: ArtObject;
  zone: Phaser.GameObjects.Zone;
  /** What the entry was drawn for: an unchanged spot is left alone. */
  drawnKey: string;
};

/**
 * [Clutter.tsx] `public/world/sparkle2.gif` — byte-identical to the CDN's
 * fx/sparkle2.gif, whose converted strip the manifest already carries.
 */
const SPARKLE_ART = `${CONFIG.PROTECTED_IMAGE_URL}/fx/sparkle2.gif`;

export class ClutterRenderer extends EntityRenderer<Slice> {
  private entries = new Map<string, Entry>();

  selector(state: MachineState): Slice {
    return {
      clutter: state.context.state.socialFarming?.clutter,
      hasHelpedToday: !!state.context.hasHelpedPlayerToday,
      visiting: state.context.visitorId !== undefined,
    };
  }

  equals = (a: Slice, b: Slice) =>
    a.clutter === b.clutter &&
    a.hasHelpedToday === b.hasHelpedToday &&
    a.visiting === b.visiting;

  async sync(slice: Slice) {
    const token = this.beginSync();
    const locations =
      slice.visiting && !slice.hasHelpedToday
        ? (slice.clutter?.locations ?? {})
        : {};

    // Drop what is gone first: a collect only removes one spot, and the
    // [Clutter.tsx] DOM unmounts just that item.
    const liveIds = new Set(Object.keys(locations));
    for (const [id, entry] of this.entries) {
      if (liveIds.has(id)) continue;
      this.destroyEntry(entry);
      this.entries.delete(id);
    }

    const textureFor = (type: string) =>
      ITEM_DETAILS[type as InventoryItemName].image;
    const drawnKeyFor = (spot: { x: number; y: number; type: string }) =>
      `${spot.x},${spot.y},${spot.type}`;
    const changed = Object.entries(locations).filter(
      ([id, spot]) => this.entries.get(id)?.drawnKey !== drawnKeyFor(spot),
    );
    if (changed.length === 0) return;

    let needsLoad = false;
    for (const [, spot] of changed) {
      const texture = textureFor(spot.type);
      if (this.scene.textures.exists(texture)) continue;
      queueImage(this.scene, texture);
      needsLoad = true;
    }
    if (!this.scene.textures.exists(artTexture(SPARKLE_ART))) {
      queueArt(this.scene, SPARKLE_ART);
      needsLoad = true;
    }
    if (needsLoad) {
      await runLoader(this.scene);
      if (this.isStale(token)) return;
    }

    for (const [id, spot] of changed) {
      const world = gridToWorld(spot);
      const texture = textureFor(spot.type);
      if (!this.scene.textures.exists(texture)) continue;
      // [Clutter.tsx] pests (z 999999) paint below garbage (z 99999999).
      const depth = DEPTHS.ALWAYS_ON_TOP + (spot.type in FARM_PEST ? 100 : 200);

      let entry = this.entries.get(id);
      if (!entry) {
        const art = this.scene.add.image(0, 0, texture).setOrigin(0.5, 0.5);
        const zone = this.scene.add
          .zone(0, 0, WORLD_TILE, WORLD_TILE)
          .setOrigin(0, 0);
        makeClickable(this.scene, zone, () => this.onClutterClick(id), {
          visitClickable: true,
          glow: () => this.entries.get(id)?.art,
        });
        entry = { art, zone, drawnKey: "" };
        entry.sparkle = resolveArtObject(this.scene, undefined, SPARKLE_ART);
        this.entries.set(id, entry);
      }
      entry.drawnKey = drawnKeyFor(spot);
      entry.art.setTexture(texture);
      entry.art.setScale(10 / entry.art.width);
      entry.art.setPosition(world.x + 8, world.y + 8);
      entry.art.setDepth(depth);
      entry.zone.setPosition(world.x, world.y);
      entry.zone.setDepth(depth);
      if (entry.sparkle) {
        // [Clutter.tsx] width 6, top 6, left 7 inside the tile.
        entry.sparkle.setOrigin(0, 0);
        entry.sparkle.setScale(6 / (entry.sparkle.frame?.width ?? 7));
        entry.sparkle.setPosition(world.x + 7, world.y + 6);
        entry.sparkle.setDepth(depth + 1);
      }
    }
  }

  private destroyEntry(entry: Entry) {
    entry.art.destroy();
    entry.sparkle?.destroy();
    entry.zone.destroy();
  }

  /** [Clutter.tsx onClick] */
  private onClutterClick(id: string) {
    const machine = this.bridge.select((state) => state);
    if (machine.context.visitorId === undefined) return;
    this.bridge.dispatch({
      type: "garbage.collected",
      id,
      visitedFarmId: machine.context.farmId,
      // [Clutter.tsx] sent as the machine holds it.
      totalHelpedToday: machine.context.totalHelpedToday,
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
    } as any);
    playActionSound("pickup_item");
    const game = this.bridge.select((state) => state.context.state);
    if (isHelpComplete({ game })) {
      this.bridge.farmModal.open("farmHelped");
    }
  }

  protected onDestroy() {
    this.entries.forEach((entry) => this.destroyEntry(entry));
    this.entries.clear();
  }
}
