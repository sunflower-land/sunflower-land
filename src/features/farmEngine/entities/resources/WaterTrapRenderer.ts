import { EMPTY_RECORD } from "../../bridge/subscriptions";
import type Phaser from "phaser";
import crabSpot1 from "assets/wharf/crab_spot_1.webp";
import crabSpot2 from "assets/wharf/crab_spot_2.webp";
import { SUNNYSIDE } from "assets/sunnyside";
import type { MachineState } from "features/game/lib/gameMachine";
import type { GameState, IslandType } from "features/game/types/game";
import {
  caughtCrustacean,
  getWaterTrapCoordinates,
} from "features/game/types/crustaceans";
import { getObjectEntries } from "lib/object";
import { PIXEL_SCALE } from "features/game/lib/constants";
import { runLoader } from "../../core/assets";
import {
  queueArt,
  resolveArtObject,
  type ArtObject,
} from "../../core/animated";
import { makeClickable } from "../../core/clickable";
import { gridToWorld, WORLD_TILE } from "../../core/coordinates";
import { DEPTHS } from "../../core/depths";
import { ProgressBarSprite } from "../../components/ProgressBarSprite";
import { EntityRenderer } from "../EntityRenderer";
import { ensureSheetAnim, queueSheet, type SheetSpec } from "./lib";
import { playActionSound } from "lib/utils/actionSounds";

/**
 * Crab-trap spots [island/fisherman/WaterTrapSpot.tsx]. Positions derive from
 * the wharf (getWaterTrapCoordinates), so this is standalone like the salt
 * farm. Empty spot art / a 2-frame placed-pot loop / sparkle + alert when
 * ready, with the in-scene soak progress bar. Empty click opens the placement
 * modal; ready click collects and shows the catch modal.
 */

type Slice = {
  landscaping: boolean;
  trapSpots: NonNullable<GameState["crabTraps"]["trapSpots"]>;
  basicLand: number;
  islandType: IslandType;
};

type TrapObjects = {
  zone: Phaser.GameObjects.Zone;
  art?: Phaser.GameObjects.Image;
  pot?: Phaser.GameObjects.Sprite;
  sparkle?: ArtObject;
  alert?: Phaser.GameObjects.Image;
  bar?: ProgressBarSprite;
};

const POT_SHEETS: Record<string, SheetSpec> = {
  "Crab Pot": {
    url: SUNNYSIDE.tools.crab_pot_placed,
    frameWidth: 13,
    frameHeight: 15,
    fps: 3,
    steps: 2,
  },
  "Mariner Pot": {
    url: SUNNYSIDE.tools.mariner_pot_placed,
    frameWidth: 15,
    frameHeight: 17,
    fps: 3,
    steps: 2,
  },
};

export class WaterTrapRenderer extends EntityRenderer<Slice> {
  private traps = new Map<string, TrapObjects>();

  selector(state: MachineState): Slice {
    const game = state.context.state;
    return {
      landscaping: state.matches("landscaping"),
      trapSpots: game.crabTraps.trapSpots ?? EMPTY_RECORD,
      basicLand: game.inventory["Basic Land"]?.toNumber() ?? 3,
      islandType: game.island.type,
    };
  }

  equals = (a: Slice, b: Slice) =>
    a.landscaping === b.landscaping &&
    a.trapSpots === b.trapSpots &&
    a.basicLand === b.basicLand &&
    a.islandType === b.islandType;

  anchorId(id: string) {
    return `waterTrap-${id}`;
  }

  async sync(slice: Slice) {
    const token = this.beginSync();
    // [Land.tsx:1302-1334] the DOM unmounts this during landscaping.
    if (slice.landscaping) {
      this.clear();
      return;
    }
    [
      crabSpot1,
      crabSpot2,
      SUNNYSIDE.fx.sparkle,
      SUNNYSIDE.icons.expression_alerted,
      SUNNYSIDE.ui.emptyBar,
    ].forEach((url) => queueArt(this.scene, url));
    Object.values(POT_SHEETS).forEach((spec) => queueSheet(this.scene, spec));
    await runLoader(this.scene);
    if (this.isStale(token)) return;

    const now = Date.now();
    const liveIds = new Set(Object.keys(slice.trapSpots));
    for (const [id, objects] of this.traps) {
      if (liveIds.has(id)) continue;
      this.destroyTrap(objects);
      this.bridge.anchors.removeAnchor(this.anchorId(id));
      this.traps.delete(id);
    }

    for (const [id, spot] of Object.entries(slice.trapSpots)) {
      const coordinates = getWaterTrapCoordinates(
        slice.basicLand,
        slice.islandType,
        id,
      );
      if (!coordinates) continue;
      const world = gridToWorld(coordinates);
      // [Land.tsx] after the sorted island elements and the Fisherman.
      const depth = DEPTHS.COASTAL_CAST + 10;

      let objects = this.traps.get(id);
      if (!objects) {
        const zone = this.scene.add
          .zone(0, 0, WORLD_TILE, WORLD_TILE)
          .setOrigin(0, 0);
        makeClickable(this.scene, zone, () => this.onTrapClick(id), {
          glow: () => this.traps.get(id)?.art,
          onHoverChange: (hovered) =>
            this.bridge.hover.set(
              hovered ? { type: "resource", kind: "waterTrap", id } : null,
            ),
        });
        objects = { zone };
        this.traps.set(id, objects);
      }
      objects.zone.setPosition(world.x, world.y);
      objects.zone.setDepth(depth);
      this.bridge.anchors.setAnchor(this.anchorId(id), {
        x: world.x,
        y: world.y,
        width: WORLD_TILE,
        height: WORLD_TILE,
      });

      const waterTrap = spot.waterTrap;
      const isReady = !!waterTrap && waterTrap.readyAt <= now;

      // Reset visuals each pass (cheap: a handful of spots).
      objects.art?.destroy();
      objects.art = undefined;
      objects.pot?.destroy();
      objects.pot = undefined;
      objects.sparkle?.destroy();
      objects.sparkle = undefined;
      objects.alert?.destroy();
      objects.alert = undefined;

      if (!waterTrap) {
        objects.bar?.destroy();
        objects.bar = undefined;
        const art = this.scene.add
          .image(
            world.x + WORLD_TILE / 2,
            world.y + WORLD_TILE / 2,
            Number(id) > 2 ? crabSpot2 : crabSpot1,
          )
          .setOrigin(0.5, 0.5)
          .setDepth(depth);
        // [WaterTrapSpot.tsx] width 15 with height:auto (preflight) — the
        // native art, centred; crab_spot_2 is 15x25, not 15x20.
        art.setScale(1);
        objects.art = art;
        continue;
      }

      const sheet = POT_SHEETS[waterTrap.type] ?? POT_SHEETS["Crab Pot"];
      const animKey = ensureSheetAnim(this.scene, sheet);
      const pot = this.scene.add
        .sprite(world.x + WORLD_TILE / 2, world.y + WORLD_TILE / 2, sheet.url)
        .setOrigin(0.5, 0.5)
        .setDepth(depth);
      pot.play({ key: animKey, repeat: -1 });
      objects.pot = pot;

      if (isReady) {
        objects.bar?.destroy();
        objects.bar = undefined;
        // The DOM sparkle is an animated GIF — play its converted strip.
        const sparkle = resolveArtObject(
          this.scene,
          undefined,
          SUNNYSIDE.fx.sparkle,
        );
        if (sparkle) {
          sparkle
            .setPosition(world.x, world.y)
            .setOrigin(0, 0)
            .setDepth(depth + 1);
          sparkle.setScale(6 / sparkle.width);
          objects.sparkle = sparkle;
        }
        // [WaterTrapSpot.tsx] `-top-8 right-3.5`: CSS px (32 / 14), the
        // icon's TOP-right corner.
        const alert = this.scene.add
          .image(
            world.x + WORLD_TILE - 14 / PIXEL_SCALE,
            world.y - 32 / PIXEL_SCALE,
            SUNNYSIDE.icons.expression_alerted,
          )
          .setOrigin(1, 0)
          .setDepth(depth + 1);
        alert.setScale(4 / alert.width);
        objects.alert = alert;
      } else if (this.bridge.ui.get().showTimers) {
        // [WaterTrapSpot.tsx] a zero-size flex wrapper at the tile's centre,
        // bottom 4; the 14px bar root centres on it and hangs below.
        const barX = world.x + WORLD_TILE / 2 - 7;
        const barY = world.y + WORLD_TILE - 4;
        objects.bar ??= new ProgressBarSprite(this.scene, {
          x: barX,
          y: barY,
          formatLength: "short",
          depth: depth + 1,
        });
        objects.bar.setPosition(barX, barY);
        this.updateBar(id, spot);
      } else {
        // [WaterTrapSpot.tsx] the bar only exists with Show Timers on.
        objects.bar?.destroy();
        objects.bar = undefined;
      }
    }
  }

  private updateBar(id: string, spot: Slice["trapSpots"][string]) {
    const objects = this.traps.get(id);
    const waterTrap = spot.waterTrap;
    if (!objects?.bar || !waterTrap) return;
    const now = Date.now();
    // [WaterTrapSpot.tsx useCountdown] whole seconds, rounded up.
    const secondsLeft = Math.max(
      Math.ceil((waterTrap.readyAt - now) / 1000),
      0,
    );
    const total = Math.max((waterTrap.readyAt - waterTrap.placedAt) / 1000, 1);
    const percentage = Math.min(
      (Math.max(total - secondsLeft, 0) / total) * 100,
      100,
    );
    objects.bar.set(percentage, secondsLeft);
    if (secondsLeft <= 0) {
      void this.sync(this.bridge.select((state) => this.selector(state)));
    }
  }

  update(_time: number, delta: number) {
    if (!this.secondElapsed(delta)) return;
    const slice = this.bridge.select((state) => this.selector(state));
    const now = Date.now();
    let turnedReady = false;
    for (const [id, spot] of Object.entries(slice.trapSpots)) {
      this.updateBar(id, spot);
      // [WaterTrapSpot.tsx live useNow] the sparkle and "!" appear when the
      // soak ends, with or without a bar to notice it.
      const readyAt = spot.waterTrap?.readyAt;
      if (readyAt !== undefined && readyAt <= now && !this.traps.get(id)?.alert)
        turnedReady = true;
    }
    if (turnedReady) {
      void this.sync(this.bridge.select((state) => this.selector(state)));
    }
  }

  /** [WaterTrapSpot.tsx handleClick] */
  private onTrapClick(id: string) {
    const game = this.bridge.select((state) => state.context.state);
    const spot = game.crabTraps.trapSpots?.[id];
    if (!spot) return;

    const waterTrap = spot.waterTrap;
    if (!waterTrap) {
      this.bridge.farmModal.open("waterTrap", id);
      return;
    }

    if (waterTrap.readyAt <= Date.now()) {
      const caught =
        waterTrap.caught ?? caughtCrustacean(waterTrap.type, waterTrap.chum);
      const [item, amount] = getObjectEntries(caught)[0] ?? [];
      // [WaterTrapSpot.tsx] only a first-ever catch gets the modal; read the
      // counter BEFORE the collect bumps it.
      const isNewCatch =
        !!item && (game.farmActivity[`${item} Caught`] ?? 0) === 0;
      this.bridge.dispatch({ type: "waterTrap.collected", trapId: id });
      playActionSound("fish_catch");
      if (item && isNewCatch) {
        this.bridge.farmModal.open("crustaceanCaught", {
          item,
          amount: amount ?? 1,
        });
      }
    }
  }

  private destroyTrap(objects: TrapObjects) {
    objects.zone.destroy();
    objects.art?.destroy();
    objects.pot?.destroy();
    objects.sparkle?.destroy();
    objects.alert?.destroy();
    objects.bar?.destroy();
  }

  private clear() {
    for (const [id, objects] of this.traps) {
      this.destroyTrap(objects);
      this.bridge.anchors.removeAnchor(this.anchorId(id));
    }
    this.traps.clear();
  }

  protected onDestroy() {
    this.clear();
  }
}
