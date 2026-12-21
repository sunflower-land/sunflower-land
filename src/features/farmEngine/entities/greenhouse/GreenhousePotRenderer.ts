import type Phaser from "phaser";
import { readyShake } from "../../core/juice";
import { SUNNYSIDE } from "assets/sunnyside";
import type { MachineState } from "features/game/lib/gameMachine";
import type { GameState } from "features/game/types/game";
import {
  PLANT_STAGES,
  GREENHOUSE_EMPTY_POT,
} from "features/greenhouse/GreenhousePot";
import { getGreenhouseReadyAt } from "features/game/events/landExpansion/greenhouseReadiness";
import { GREENHOUSE_CROP_TIME_SECONDS } from "features/game/lib/greenhouseGrowTimes";
import {
  getGreenhouseBoostWindows,
  getGreenhouseGlowWindows,
} from "features/game/lib/boostWindows";
import type { GreenHouseCropSeedName } from "features/game/types/crops";
import {
  getOilUsage,
  SEED_TO_PLANT,
} from "features/game/events/landExpansion/plantGreenhouse";
import { GREENHOUSE_COMPOST } from "features/game/types/composters";
import type { GreenhouseCompostName } from "features/game/types/composters";
import { SUNNYSIDE as SUNNY } from "assets/sunnyside";
import powerup from "assets/icons/level_up.png";
import Decimal from "decimal.js-light";
import { flashPotOilWarning } from "../../bridge/GameBridge";
import { queueImage, runLoader } from "../../core/assets";
import { makeClickable } from "../../core/clickable";
import { readNodeTimer } from "../../core/clock";
import { DEPTHS } from "../../core/depths";
import { ProgressBarSprite } from "../../components/ProgressBarSprite";
import { EntityRenderer } from "../EntityRenderer";

/**
 * The greenhouse's four pots [greenhouse/GreenhousePot.tsx]. Unlike the farm
 * surfaces these aren't grid-placed — the DOM pins them at fixed offsets
 * inside the room art, so the layout is a small table here too.
 *
 * Empty pot -> click plants the selected greenhouse seed; growing -> staged
 * art + progress bar; ready -> click harvests. All
 * timing comes from the same boost-window helpers the DOM uses.
 */

type Slice = {
  pots: GameState["greenhouse"]["pots"];
  /** Boost windows read wider state; this is the ref that moves with them. */
  collectibles: GameState["collectibles"];
  bumpkin: GameState["bumpkin"];
  /** When the Codex farm buff has been on. */
  codexBuffWindows?: NonNullable<GameState["codex"]>["buffWindows"];
};

const POT_WIDTH = 28;

/**
 * [GreenhouseInside.tsx] pot offsets inside the 176x192 room, in source px
 * from the room's left/right and bottom edges.
 */
const POT_LAYOUT: Record<
  number,
  { left?: number; right?: number; bottom: number }
> = {
  1: { left: 26, bottom: 95 },
  2: { left: 26, bottom: 46 },
  3: { right: 26, bottom: 95 },
  4: { right: 26, bottom: 46 },
};

const ROOM = { width: 176, height: 192 };

type PotObjects = {
  art: Phaser.GameObjects.Image;
  zone: Phaser.GameObjects.Zone;
  bar?: ProgressBarSprite;
  fertiliser?: Phaser.GameObjects.Image;
  fertiliserName?: string;
  /** The "nothing planted" ! over an empty pot [GreenhousePot.tsx]. */
  alert?: Phaser.GameObjects.Image;
  /** Height of the pot's DOM box last published as its anchor. */
  anchorHeight?: number;
};

export class GreenhousePotRenderer extends EntityRenderer<Slice> {
  private pots = new Map<number, PotObjects>();

  selector(state: MachineState): Slice {
    const game = state.context.state;
    return {
      pots: game.greenhouse.pots,
      collectibles: game.collectibles,
      bumpkin: game.bumpkin,
      codexBuffWindows: game.codex?.buffWindows,
    };
  }

  equals = (a: Slice, b: Slice) =>
    a.pots === b.pots &&
    a.collectibles === b.collectibles &&
    a.bumpkin === b.bumpkin &&
    a.codexBuffWindows === b.codexBuffWindows;

  /** The room is centred on the origin, so pots resolve against its box. */
  private potOrigin(id: number) {
    return greenhousePotOrigin(id);
  }

  async sync(slice: Slice) {
    const token = this.beginSync();
    queueImage(this.scene, GREENHOUSE_EMPTY_POT);
    queueImage(this.scene, SUNNYSIDE.ui.emptyBar);
    queueImage(this.scene, powerup);
    queueImage(this.scene, SUNNY.icons.stopwatch);
    queueImage(this.scene, SUNNYSIDE.icons.expression_alerted);
    for (const pot of Object.values(slice.pots)) {
      const name = pot?.plant?.name;
      if (!name) continue;
      Object.values(PLANT_STAGES[name]).forEach((url) =>
        queueImage(this.scene, url),
      );
    }
    await runLoader(this.scene);
    if (this.isStale(token)) return;

    for (const id of [1, 2, 3, 4]) {
      this.syncPot(id, slice);
    }
  }

  /**
   * [GreenhousePot.tsx] the click target is the <img> itself: 28 wide and
   * as tall as the art at that width (bottom-aligned, like the art here).
   */
  private fitZoneToImg(objects: {
    art: Phaser.GameObjects.Image;
    zone: Phaser.GameObjects.Zone;
  }) {
    const { art, zone } = objects;
    const width = art.frame?.width ?? art.width;
    const height = art.frame?.height ?? art.height;
    if (!width || !height) return;
    zone.setSize(POT_WIDTH, (height * POT_WIDTH) / width);
  }

  private syncPot(id: number, slice: Slice) {
    const game = this.bridge.select((state) => state.context.state);
    const pot = slice.pots[id];
    const plant = pot?.plant;
    const { x, bottom } = this.potOrigin(id);
    const depth = DEPTHS.ENTITY_BASE + bottom;

    let objects = this.pots.get(id);
    if (!objects) {
      const art = this.scene.add
        .image(0, 0, GREENHOUSE_EMPTY_POT)
        .setOrigin(0, 1);
      const zone = this.scene.add
        .zone(0, 0, POT_WIDTH, POT_WIDTH)
        .setOrigin(0, 1);
      makeClickable(this.scene, zone, () => this.onPotClick(id), {
        glow: () => this.pots.get(id)?.art,
      });
      objects = { art, zone };
      this.pots.set(id, objects);
    }

    objects.zone.setPosition(x, bottom);
    objects.zone.setDepth(depth);
    objects.art.setPosition(x, bottom);
    objects.art.setDepth(depth);

    this.syncFertiliserBadge(objects, pot?.fertiliser?.name, x, bottom, depth);

    if (!plant) {
      objects.art.setTexture(GREENHOUSE_EMPTY_POT);
      objects.art.setScale(1);
      objects.art.setX(x + (POT_WIDTH - objects.art.width) / 2);
      this.syncBox(id, objects, x, bottom);
      this.clearExtras(objects);
      this.syncEmptyAlert(objects, x, bottom, depth);
      return;
    }
    objects.alert?.destroy();
    objects.alert = undefined;

    const windows = [
      ...getGreenhouseBoostWindows(game, plant.name),
      ...getGreenhouseGlowWindows(pot?.fertiliser),
    ];
    const readyAt = getGreenhouseReadyAt(plant, game, pot?.fertiliser);
    const reading = readNodeTimer(
      {
        startedAt: plant.plantedAt,
        // [GreenhousePot.tsx] a plant with no marker reads as its raw grow
        // time; work banked across Greenhouse moves is folded into the fill.
        baseDurationMs:
          plant.baseDurationMs ??
          GREENHOUSE_CROP_TIME_SECONDS[plant.name] * 1000,
        bankedMs: plant.boostedTime ?? 0,
        windows,
      },
      Date.now(),
    );
    const percentage = reading.progress * 100;
    const stage =
      percentage < 20
        ? "seedling"
        : percentage < 50
          ? "growing"
          : percentage < 100
            ? "almost"
            : "ready";

    const texture = PLANT_STAGES[plant.name][stage];
    if (this.scene.textures.exists(texture)) {
      objects.art.setTexture(texture);
      // Pixel-art rule: draw at native size (1 art px = 1 world px). The DOM
      // forces every stage to 28 wide, which resamples the 29px "almost"
      // frames; here they stay crisp, centred on the pot box.
      objects.art.setScale(1);
      objects.art.setX(x + (POT_WIDTH - objects.art.width) / 2);
      this.fitZoneToImg(objects);
    }
    this.syncBox(id, objects, x, bottom);

    const now = Date.now();
    const secondsLeft = Math.max(Math.ceil((readyAt - now) / 1000), 0);

    // [GreenhousePot.tsx] bar at (left 6.5, bottom 2.5), 15 wide.
    if (this.bridge.ui.get().showTimers && secondsLeft > 0) {
      objects.bar ??= new ProgressBarSprite(this.scene, {
        x: x + 6.5,
        y: bottom - 2.5 - 7,
        formatLength: "short",
        depth: depth + 2,
      });
      objects.bar.setPosition(x + 6.5, bottom - 2.5 - 7);
      objects.bar.set(percentage, secondsLeft);
    } else {
      objects.bar?.destroy();
      objects.bar = undefined;
    }
  }

  /**
   * [GreenhousePot.tsx] the pot's box is its image drawn 28 wide: that is
   * what takes the click, and what the quick-select discs (top -200%), the
   * oil warning and the timer popover are placed against.
   */
  private syncBox(id: number, objects: PotObjects, x: number, bottom: number) {
    const { width, height: native } = objects.art.frame;
    const height = Math.round((POT_WIDTH * native) / width);
    if (objects.anchorHeight === height) return;
    objects.anchorHeight = height;
    objects.zone.setSize(POT_WIDTH, height);
    this.bridge.anchors.setAnchor(`greenhouse-pot-${id}`, {
      x,
      y: bottom - height,
      width: POT_WIDTH,
      height,
    });
  }

  /**
   * [GreenhousePot.tsx onClick + harvest] fertilise-first, then plant when
   * empty (seed + oil guards) or harvest when ready.
   */
  private onPotClick(id: number) {
    const game = this.bridge.select((state) => state.context.state);
    const pot = game.greenhouse.pots[id];
    const selected = this.bridge.ui.get().selectedItem;

    // A selected compost applies to any unfertilised pot first.
    const tryFertilise = () => {
      if (!selected || !(selected in GREENHOUSE_COMPOST) || pot?.fertiliser) {
        return false;
      }
      // The DOM reaches the reducer unguarded and would throw the machine
      // into its error screen on zero compost; don't.
      if (!(game.inventory[selected] ?? new Decimal(0)).gte(1)) return false;
      this.bridge.dispatch({
        type: "greenhouse.fertilised",
        id,
        fertiliser: selected as GreenhouseCompostName,
      });
      return true;
    };

    if (!pot?.plant) {
      if (tryFertilise()) return;

      const seed = selected as GreenHouseCropSeedName | undefined;
      const valid =
        seed &&
        SEED_TO_PLANT[seed] &&
        (game.inventory[seed] ?? new Decimal(0)).gte(1);
      if (!valid) {
        // [GreenhousePot.tsx plantSeed] the quick-select disc row. Deferred
        // past this pointerdown so its outside-click closer survives.
        if (this.bridge.ui.get().enableQuickSelect) {
          setTimeout(
            () =>
              this.bridge.quickSelect.set({
                anchorId: `greenhouse-pot-${id}`,
                patchId: `${id}`,
              }),
            0,
          );
        }
        return;
      }

      const { usage: oilRequired } = getOilUsage({ seed, game });
      if (oilRequired > game.greenhouse.oil) {
        flashPotOilWarning(this.bridge, `greenhouse-pot-${id}`, oilRequired);
        return;
      }

      this.bridge.dispatch({ type: "greenhouse.planted", id, seed });
      return;
    }

    const readyAt = getGreenhouseReadyAt(pot.plant, game, pot.fertiliser);
    if (Date.now() < readyAt) {
      if (tryFertilise()) return;
      // [GreenhousePot.tsx harvest] the crop's TimerPopover for 2s, at the
      // top of the plant img (drawn 28 wide, so as tall as its aspect).
      const art = this.pots.get(id)?.art;
      const { x, bottom } = this.potOrigin(id);
      const height = art
        ? (POT_WIDTH * art.frame.height) / art.frame.width
        : POT_WIDTH;
      const anchorId = `greenhouse-pot-timer-${id}`;
      this.bridge.anchors.setAnchor(anchorId, {
        x,
        y: bottom - height,
        width: POT_WIDTH,
        height,
      });
      const request = { anchorId, potId: id };
      this.bridge.potTimer.set(request);
      this.scene.time.delayedCall(2000, () => {
        if (this.bridge.potTimer.get() === request) {
          this.bridge.potTimer.set(null);
        }
      });
      return;
    }
    this.bridge.dispatch({ type: "greenhouse.harvested", id });
  }

  /** [GreenhousePotFertiliserBadges] powerup for Goodie, stopwatch for Glow. */
  private syncFertiliserBadge(
    objects: PotObjects,
    name: string | undefined,
    x: number,
    bottom: number,
    depth: number,
  ) {
    if (name !== objects.fertiliserName) {
      objects.fertiliser?.destroy();
      objects.fertiliser = undefined;
      objects.fertiliserName = name;
    }
    if (!name) return;
    const icon = name === "Greenhouse Goodie" ? powerup : SUNNY.icons.stopwatch;
    if (!this.scene.textures.exists(icon)) return;
    if (!objects.fertiliser) {
      // Native size — see the pixel-art rule note above.
      objects.fertiliser = this.scene.add.image(0, 0, icon).setOrigin(1, 1);
      objects.fertiliser.setScale(1);
    }
    // [GreenhousePot.tsx] bottom 2, right 0 of the 28px pot box.
    objects.fertiliser.setPosition(x + POT_WIDTH, bottom - 2);
    objects.fertiliser.setDepth(depth + 2);
  }

  /**
   * [GreenhousePot.tsx] nothing planted: the same ! the Greenhouse shows on
   * the farm — 4px wide, centred, top -10 of the 28px-wide pot box.
   */
  private syncEmptyAlert(
    objects: PotObjects,
    x: number,
    bottom: number,
    depth: number,
  ) {
    const texture = SUNNYSIDE.icons.expression_alerted;
    // The DOM box is as tall as the empty pot drawn 28 wide.
    const potHeight = (POT_WIDTH * objects.art.height) / objects.art.width;
    const alertX = x + POT_WIDTH / 2 - 2;
    const alertY = bottom - potHeight - 10;
    if (!objects.alert) {
      if (!this.scene.textures.exists(texture)) return;
      objects.alert = this.scene.add
        .image(alertX, alertY, texture)
        .setOrigin(0, 0);
      objects.alert.setScale(4 / objects.alert.width);
      // [GreenhousePot.tsx] the `ready` shake with animations on.
      readyShake(
        this.scene,
        objects.alert,
        4000,
        () => this.bridge.ui.get().showAnimations,
      );
    }
    // Only moved when its spot changes, so a running shake isn't reset.
    if (objects.alert.getData("restAt") !== `${alertX},${alertY}`) {
      objects.alert.setPosition(alertX, alertY);
      objects.alert.setData("restAt", `${alertX},${alertY}`);
    }
    objects.alert.setDepth(depth + 2);
  }

  /** Bars tick once a second like every other timed renderer. */
  update(_time: number, delta: number) {
    if (!this.secondElapsed(delta)) return;
    const slice = this.bridge.select((state) => this.selector(state));
    for (const id of [1, 2, 3, 4]) this.syncPot(id, slice);
  }

  private clearExtras(objects: PotObjects) {
    objects.bar?.destroy();
    objects.bar = undefined;
  }

  protected onDestroy() {
    this.pots.forEach((objects, id) => {
      objects.art.destroy();
      objects.zone.destroy();
      objects.fertiliser?.destroy();
      objects.alert?.destroy();
      this.clearExtras(objects);
      this.bridge.anchors.removeAnchor(`greenhouse-pot-${id}`);
    });
    this.pots.clear();
  }
}

/** Room-centred world origin of a greenhouse pot [POT_LAYOUT]. */
export function greenhousePotOrigin(id: number): { x: number; bottom: number } {
  const layout = POT_LAYOUT[id];
  const roomLeft = -ROOM.width / 2;
  const roomBottom = ROOM.height / 2;
  const x =
    layout.right !== undefined
      ? roomLeft + ROOM.width - layout.right - POT_WIDTH
      : roomLeft + (layout.left ?? 0);
  return { x, bottom: roomBottom - layout.bottom };
}
