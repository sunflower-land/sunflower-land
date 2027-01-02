import Phaser from "phaser";
import { v4 as uuidv4 } from "uuid";
import { SUNNYSIDE } from "assets/sunnyside";
import { markPhotoUi } from "features/photoMode/lib/photoUi";
import powerup from "assets/icons/level_up.png";
import tornadoIcon from "assets/icons/tornado.webp";
import tsunamiIcon from "assets/icons/tsunami.webp";
import greatFreezeIcon from "assets/icons/great-freeze.webp";
import locust from "assets/icons/locust.webp";
import sunshower from "assets/icons/sunshower.webp";
import bee from "assets/icons/bee.webp";
import { getActiveCalendarEvent } from "features/game/types/calendar";
import { getGreatFreezeLock } from "features/game/lib/weatherGreatFreeze";
import type { MachineState } from "features/game/lib/gameMachine";
import type { GameState } from "features/game/types/game";
import { CROPS, type CropName } from "features/game/types/crops";
import isEqual from "lodash.isequal";
import {
  getAffectedWeather,
  getSupportedPlots,
  isPlotFertile,
} from "features/game/events/landExpansion/plant";
import {
  getCropYieldAmount,
  getReward,
  isReadyToHarvest,
} from "features/game/events/landExpansion/harvest";
import {
  computeReadyAt,
  getCropFertiliserWindows,
  getCropPlotBoostWindows,
  workAccruedAt,
  type BoostWindow,
} from "features/game/lib/boostWindows";
import { isSeasonedPlayer } from "features/game/lib/seasonedPlayer";
import {
  CROP_COMPOST,
  type CropCompostName,
} from "features/game/types/composters";
import {
  isCropSeed,
  SEASONAL_SEEDS,
  SEEDS,
  type SeedName,
} from "features/game/types/seeds";
import {
  CHAPTER_CROP_WEEK_SEED,
  hasChapterCropWeekAccess,
} from "features/game/types/chapterCropWeek";
import { ITEM_DETAILS } from "features/game/types/images";
import {
  CROP_LIFECYCLE,
  HARVEST_PROC_ANIMATION,
  SOIL_IMAGES,
} from "features/island/plots/lib/plant";
import { getYieldColour } from "features/island/plots/Plot";
import {
  getTotalCropsPlanted,
  getTutorialHarvestPlot,
  getTutorialPlantPlot,
  isHarvestingFirstRhubarb,
  TUTORIAL_PLOT_COUNT,
  TUTORIAL_RHUBARB_COUNT,
} from "features/island/plots/lib/tutorialPlots";
import { getTutorialNudge } from "features/island/lib/tutorialNudge";
import {
  getGrowthStage,
  getHarvestMetrics,
} from "features/island/plots/components/FertilePlot";
import {
  getCurrentBiome,
  type LandBiomeName,
} from "features/island/biomes/biomes";
import { gameAnalytics } from "lib/gameAnalytics";
import { queueImage, queueSpritesheet, runLoader } from "../../core/assets";
import { nativeScale, fitWidth } from "../../core/pixelArt";
import { makeClickable, type Affordance } from "../../core/clickable";
import { PAN_DEAD_ZONE_CSS_PX } from "../../core/camera";
import { DPR } from "../../core/rendering";
import { readNodeTimer } from "../../core/clock";
import { gridToWorld, WORLD_TILE } from "../../core/coordinates";
import { registerMovableArt } from "../../core/movableArt";
import { DEPTHS } from "../../core/depths";
import { playSound } from "../../core/sounds";
import { playYieldFloat } from "../../components/YieldFloat";
import { pulsate } from "../../core/juice";
import { ProgressBarSprite } from "../../components/ProgressBarSprite";
import { EntityRenderer } from "../EntityRenderer";
import { playActionSound } from "lib/utils/actionSounds";
import { callAtWallTime } from "../../core/wallClock";
import {
  sameBoostSources,
  selectBoostSources,
  type BoostSources,
} from "../boostSources";
import { getPlotRanks, isRankFertile } from "./plotFertility";

/**
 * Crop plots [Plot.tsx / FertilePlot.tsx / Soil.tsx]. The template entity
 * renderer: one instance reconciles every plot by id. Everything on the game
 * layer is Phaser — soil/crop-stage art, the harvest firework, the progress
 * bar, corner status icons and the floating +N; growth-stage flips come from
 * the FarmClock (one pass a second, no per-plot timers). React keeps only the
 * hover TimerPopover (CropsUI) and the chest-reward flow (ResourcesUI), fed
 * through per-plot anchors and the bridge's hover/chestReward channels. Every
 * click dispatches the same machine events the DOM plot does.
 */

type Slice = {
  crops: GameState["crops"];
  island: GameState["island"];
  waterWell: GameState["waterWell"];
  buildings: GameState["buildings"];
  // Boost windows and fertility read wider state; collectibles is the ref
  // that changes when boost sources are placed or removed.
  collectibles: GameState["collectibles"];
  // The other boost-window and weather inputs [Plot.tsx recomputes its
  // windows and weather from the whole state].
  boostSources: BoostSources;
  // Inputs of the tutorial arrow [Plot.tsx getTutorialNudge + the target-plot
  // helpers]. Only a basic island can carry a plot nudge, so these stay
  // undefined everywhere else and established farms never re-sync on them.
  farmActivity?: GameState["farmActivity"];
  inventory?: GameState["inventory"];
  experience?: number;
  deliveriesFulfilled?: number;
  expansionConstruction?: GameState["expansionConstruction"];
};

type PlotTiming = {
  startedAt: number;
  baseDurationMs: number;
  /** Work banked before a landscaping lift [FertilePlot.tsx bankedMs]. */
  bankedMs: number;
  windows: BoostWindow[];
};

type PlotObjects = {
  art: Phaser.GameObjects.Image;
  zone: Phaser.GameObjects.Zone;
  unregisterClock?: () => void;
  bar?: ProgressBarSprite;
  timing?: PlotTiming;
  cornerIcons: Phaser.GameObjects.Image[];
  /** The growing crop's timer spec, for the hover affordance. */
  growing?: { crop: CropName; spec: Parameters<typeof readNodeTimer>[0] };
  /** The weather-destroyed event icon, kept while the plot stays affected. */
  weatherIcon?: Phaser.GameObjects.Image;
  /**
   * Whether the plot renders as a FertilePlot — Plot.tsx returns the
   * non-fertile / weather plots before it ever draws the tutorial arrow.
   */
  arrowEligible: boolean;
  /** Tutorial click arrow [Plot.tsx showHarvestArrow / showPlantArrow]. */
  tutorialIcon?: Phaser.GameObjects.Image;
  tutorialTween?: Phaser.Tweens.Tween;
  /** What this plot was last drawn from; an unchanged plot is not redrawn. */
  drawnFrom?: { plot: GameState["crops"][string]; fertile: boolean };
};

/**
 * Farm-wide inputs every plot's drawing reads: biome, fertility, the boost
 * windows [getCropPlotBoostWindows reads collectibles, home collectibles,
 * buffs and boost history], weather and the timers setting. When any of them
 * changes, every plot is redrawn.
 */
type FarmInputs = {
  island: GameState["island"];
  waterWell: GameState["waterWell"];
  buildings: GameState["buildings"];
  collectibles: GameState["collectibles"];
  boostSources: BoostSources;
  /**
   * Time-driven weather and fertility: the active calendar event (24h
   * windows), the Great Freeze lock and the supported plot count (a well
   * upgrade finishing) [Plot.tsx re-reads them on its 1s clock].
   */
  timeKey: string;
  showTimers: boolean;
};

/**
 * Same reference, or the same value: an autosave or layout swap hands back
 * an equal copy of the whole tree, which must not count as a change.
 * lodash's isEqual returns at once on identical references, so the usual
 * case costs a comparison per field.
 */
const same = <T>(a: T, b: T) => a === b || isEqual(a, b);

const sameFarm = (a: FarmInputs, b: FarmInputs) =>
  (Object.keys(a) as (keyof FarmInputs)[]).every((key) => same(a[key], b[key]));

/**
 * The sweep: hold a ready or empty plot, then drag across the field to
 * harvest, plant or fertilise every plot the pointer passes over.
 */
type Sweep = {
  mode: "harvest" | "plant" | "fertilise";
  /** The seed held when a plant sweep began. */
  seed?: SeedName;
  /** The fertiliser held when a fertilise sweep began. */
  fertiliser?: CropCompostName;
  pointer: Phaser.Input.Pointer;
  /** The last world point handled, so a fast drag skips no plot between. */
  last: { x: number; y: number };
  /** The plot last passed over with nothing to do, not re-checked per move. */
  missed?: string;
  icon?: Phaser.GameObjects.Image;
};

/** How long a press rests on a plot before it becomes a sweep. */
const SWEEP_HOLD_MS = 400;
/** World px between the points tested along a fast drag. */
const SWEEP_SAMPLE_PX = 4;
/** The held icon rides above the pointer, clear of a fingertip. */
const SWEEP_ICON_LIFT = { touch: 18, mouse: 8 };

const ART_TOP_OFFSET = -12; // fertile soil/crop art rides above the tile
const DRY_TOP_OFFSET = 2; // non-fertile soil sits low in it

export const cropAnchorId = (id: string) => `plot-${id}`;

/**
 * [Land.tsx -> MapPlacement] a plot's top-left with its saved pixel offset
 * (oX/oY), and `rowY`, its row without the offset: the DOM sorts by the
 * integer y, so the offset moves the art but not its depth.
 */
const plotWorld = (plot: {
  x?: number;
  y?: number;
  oX?: number;
  oY?: number;
}) => {
  const world = gridToWorld({
    x: plot.x ?? 0,
    y: plot.y ?? 0,
    oX: plot.oX,
    oY: plot.oY,
  });
  return { ...world, rowY: gridToWorld({ x: 0, y: plot.y ?? 0 }).y };
};

export class CropRenderer extends EntityRenderer<Slice> {
  private plots = new Map<string, PlotObjects>();
  // Per-plot, like the DOM's per-component clickedAt — a global buffer would
  // swallow rapid taps across DIFFERENT plots.
  private clickedAt = new Map<string, number>();
  /** Date.now() at the last once-a-second pass [Plot.tsx useNow live]. */
  private tickNow = 0;
  /** A crop just became ready — the tutorial arrow may have a new target. */
  private tutorialDirty = false;
  /** The farm-wide inputs of the last sync. */
  private drawnFarm: FarmInputs | undefined;
  /**
   * [Plot.tsx isPlotFertile] fertility reads the Water Well upgrade against
   * the clock: when it finishes, the newly supported plots turn fertile.
   */
  private wellUpgradeAt: number | undefined;
  private cancelWellUpgrade: (() => void) | undefined;
  /** The plot ids of the last sync, joined. */
  private drawnPlotIds = "";
  /** A press resting on a plot, waiting out SWEEP_HOLD_MS. */
  private sweepHold:
    | { timer: number; pointer: Phaser.Input.Pointer; downTime: number }
    | undefined;
  private sweep: Sweep | undefined;
  private detachSweepInput?: () => void;

  // showTimers changes re-shape the bars: EntityRenderer.mount re-syncs on
  // them, and showTimers is a farm input, so every plot is redrawn. (A second
  // subscription here used to redraw all the plots on ANY ui change.)

  selector(state: MachineState): Slice {
    const game = state.context.state;
    const tutorialIsland = game.island.type === "basic";
    return {
      crops: game.crops,
      island: game.island,
      waterWell: game.waterWell,
      buildings: game.buildings,
      collectibles: game.collectibles,
      boostSources: selectBoostSources(game),
      farmActivity: tutorialIsland ? game.farmActivity : undefined,
      inventory: tutorialIsland ? game.inventory : undefined,
      experience: tutorialIsland ? game.bumpkin.experience : undefined,
      deliveriesFulfilled: tutorialIsland
        ? game.delivery.fulfilledCount
        : undefined,
      expansionConstruction: tutorialIsland
        ? game.expansionConstruction
        : undefined,
    };
  }

  equals = (a: Slice, b: Slice) =>
    a.crops === b.crops &&
    a.island === b.island &&
    a.waterWell === b.waterWell &&
    a.buildings === b.buildings &&
    a.collectibles === b.collectibles &&
    sameBoostSources(a.boostSources, b.boostSources) &&
    a.farmActivity === b.farmActivity &&
    a.inventory === b.inventory &&
    a.experience === b.experience &&
    a.deliveriesFulfilled === b.deliveriesFulfilled &&
    a.expansionConstruction === b.expansionConstruction;

  private movingUnsubscribe?: () => void;
  private unregisterMovable?: () => void;

  async sync(slice: Slice) {
    this.movingUnsubscribe ??= this.bridge.landscapingMoving.subscribe(() =>
      this.applyMovingVisibility(),
    );
    this.unregisterMovable ??= registerMovableArt(this.scene, (name, id) => {
      if (name !== "Crop Plot") return undefined;
      const objects = this.plots.get(id);
      return objects
        ? [
            objects.art,
            ...objects.cornerIcons,
            objects.weatherIcon,
            objects.tutorialIcon,
          ]
        : undefined;
    });
    this.detachSweepInput ??= this.attachSweepInput();
    const token = this.beginSync();
    const biome = getCurrentBiome(slice.island);

    const upgradeReadyAt = slice.waterWell.upgradeReadyAt ?? 0;
    const pendingUpgrade =
      upgradeReadyAt > Date.now() ? upgradeReadyAt : undefined;
    if (pendingUpgrade !== this.wellUpgradeAt) {
      this.cancelWellUpgrade?.();
      this.cancelWellUpgrade = undefined;
      this.wellUpgradeAt = pendingUpgrade;
      if (pendingUpgrade !== undefined) {
        this.cancelWellUpgrade = callAtWallTime(
          this.scene,
          pendingUpgrade,
          () => {
            this.cancelWellUpgrade = undefined;
            this.wellUpgradeAt = undefined;
            if (this.destroyed) return;
            void this.sync(this.bridge.select((state) => this.selector(state)));
          },
        );
      }
    }

    queueImage(this.scene, SOIL_IMAGES[biome].regular);
    queueImage(this.scene, SOIL_IMAGES[biome].dry);
    queueImage(this.scene, SUNNYSIDE.ui.emptyBar);
    [
      SUNNYSIDE.icons.basket,
      SUNNYSIDE.icons.lightning,
      SUNNYSIDE.icons.stopwatch,
      powerup,
      locust,
      sunshower,
      bee,
      tornadoIcon,
      tsunamiIcon,
      greatFreezeIcon,
      SUNNYSIDE.icons.click_icon,
    ].forEach((url) => queueImage(this.scene, url));
    for (const plot of Object.values(slice.crops)) {
      const name = plot.crop?.name;
      if (!name) continue;
      const lifecycle = CROP_LIFECYCLE[biome][name];
      [
        lifecycle.seedling,
        lifecycle.halfway,
        lifecycle.almost,
        lifecycle.ready,
      ].forEach((url) => queueImage(this.scene, url));
    }
    await runLoader(this.scene);
    if (this.isStale(token)) return;

    // Remove plots that no longer exist, or were lifted into the chest
    // [Land.tsx draws only plots with x/y].
    const isPlaced = (id: string) =>
      slice.crops[id]?.x !== undefined && slice.crops[id]?.y !== undefined;
    for (const [id, objects] of this.plots) {
      if (isPlaced(id)) continue;
      objects.unregisterClock?.();
      objects.art.destroy();
      objects.zone.destroy();
      objects.bar?.destroy();
      objects.tutorialTween?.remove();
      objects.tutorialIcon?.destroy();
      this.clearCornerIcons(objects);
      this.clearWeatherIcon(objects);
      this.bridge.anchors.removeAnchor(cropAnchorId(id));
      this.plots.delete(id);
      this.clickedAt.delete(id);
    }

    // Farm-wide, so resolved once per sync (on first use) rather than once
    // per plot.
    const game = this.gameState();
    let plotWindows: ReturnType<typeof getCropPlotBoostWindows> | undefined;
    const getPlotWindows = () =>
      (plotWindows ??= getCropPlotBoostWindows(this.gameState()));

    // A harvest changes one plot. Redraw only the plots whose own data or
    // fertility changed, unless a farm-wide input changed too; redrawing
    // all of them re-registered every clock and re-set every bar per tap.
    const farm: FarmInputs = {
      island: slice.island,
      waterWell: slice.waterWell,
      buildings: slice.buildings,
      collectibles: slice.collectibles,
      boostSources: slice.boostSources,
      timeKey: this.timeKey(game, Date.now()),
      showTimers: this.bridge.ui.get().showTimers,
    };
    // Adding or removing a plot can move other plots in or out of a
    // weather event's damage [isCropDestroyed ranks every plot], so it
    // redraws them all too.
    const plotIds = Object.keys(slice.crops).join();
    const farmChanged =
      !this.drawnFarm ||
      plotIds !== this.drawnPlotIds ||
      !sameFarm(this.drawnFarm, farm);
    this.drawnFarm = farm;
    this.drawnPlotIds = plotIds;

    // Fertility ranks once per sync, not a full sort per plot.
    const ranks = getPlotRanks(slice.crops);
    const supportedPlots = getSupportedPlots({
      wellLevel: slice.waterWell.level,
      buildings: slice.buildings,
      upgradeReadyAt: slice.waterWell.upgradeReadyAt ?? 0,
      createdAt: Date.now(),
      island: slice.island.type,
    });

    for (const id of Object.keys(slice.crops)) {
      if (!isPlaced(id)) continue;
      const fertile = isRankFertile(ranks, id, supportedPlots);
      const drawnFrom = this.plots.get(id)?.drawnFrom;
      if (
        !farmChanged &&
        drawnFrom &&
        drawnFrom.fertile === fertile &&
        same(drawnFrom.plot, slice.crops[id])
      ) {
        continue;
      }
      this.syncPlot(id, slice, biome, fertile, getPlotWindows);
    }

    this.tutorialDirty = false;
    this.syncTutorialIcons();
    // Objects (re)created mid-drag must stay hidden.
    this.applyMovingVisibility();
  }

  /**
   * [MovableComponent] the landscaping drag preview IS the plot: hide the
   * original, its bar and its icons while it is dragged.
   */
  private applyMovingVisibility() {
    const moving = this.bridge.landscapingMoving.get();
    for (const [id, objects] of this.plots) {
      const hidden =
        !!moving?.dragging && moving.name === "Crop Plot" && moving.id === id;
      objects.art.setVisible(!hidden);
      objects.bar?.setVisible(!hidden);
      objects.weatherIcon?.setVisible(!hidden);
      objects.tutorialIcon?.setVisible(!hidden);
      objects.cornerIcons.forEach((icon) => icon.setVisible(!hidden));
    }
  }

  private syncPlot(
    id: string,
    slice: Slice,
    biome: LandBiomeName,
    fertile: boolean,
    getPlotWindows: () => ReturnType<typeof getCropPlotBoostWindows>,
  ) {
    const plot = slice.crops[id];
    const world = plotWorld(plot);

    let objects = this.plots.get(id);
    if (!objects) {
      const art = this.scene.add
        .image(world.x, world.y, SOIL_IMAGES[biome].regular)
        .setOrigin(0, 0);
      const zone = this.scene.add
        .zone(world.x, world.y, WORLD_TILE, WORLD_TILE)
        .setOrigin(0, 0);
      makeClickable(this.scene, zone, () => this.onPlotClick(id), {
        onHoverChange: (hovered) =>
          this.bridge.hover.set(hovered ? { type: "crop", id } : null),
        glow: () => this.plots.get(id)?.art,
        affordance: () => this.plotAffordance(id),
      });
      zone.on("pointerdown", (pointer: Phaser.Input.Pointer) =>
        this.holdForSweep(id, pointer),
      );
      objects = { art, zone, cornerIcons: [], arrowEligible: false };
      this.plots.set(id, objects);
    }

    objects.zone.setPosition(world.x, world.y);
    objects.zone.setDepth(DEPTHS.ENTITY_BASE + world.rowY);
    objects.art.setDepth(DEPTHS.ENTITY_BASE + world.rowY);

    this.bridge.anchors.setAnchor(cropAnchorId(id), {
      x: world.x,
      y: world.y,
      width: WORLD_TILE,
      height: WORLD_TILE,
    });

    objects.unregisterClock?.();
    objects.unregisterClock = undefined;
    objects.drawnFrom = { plot, fertile };
    objects.growing = undefined;

    const game = this.gameState();

    // [Plot.tsx] a non-fertile plot is NonFertilePlot before any weather.
    if (!fertile) {
      objects.arrowEligible = false;
      this.setArt(objects, world, SOIL_IMAGES[biome].dry, DRY_TOP_OFFSET);
      this.clearBar(objects);
      this.clearWeatherIcon(objects);
      return;
    }

    // Weather-destroyed plot [TornadoPlot/TsunamiPlot/GreatFreezePlot]: dry
    // soil + the event icon top-right; click opens the affected modal.
    const weather = getAffectedWeather({ id, game, createdAt: Date.now() });
    const weatherAffected =
      weather === "tornado" ||
      weather === "tsunami" ||
      weather === "greatFreeze";
    objects.arrowEligible = !weatherAffected;
    if (weatherAffected) {
      this.setArt(objects, world, SOIL_IMAGES[biome].dry, DRY_TOP_OFFSET);
      this.clearBar(objects);
      const iconSrc =
        weather === "tornado"
          ? tornadoIcon
          : weather === "tsunami"
            ? tsunamiIcon
            : greatFreezeIcon;
      if (this.scene.textures.exists(iconSrc)) {
        // Kept across syncs; only its texture changes with the event.
        const icon =
          objects.weatherIcon ??
          this.scene.add.image(0, 0, iconSrc).setOrigin(0, 0);
        objects.weatherIcon = icon;
        if (icon.texture.key !== iconSrc) icon.setTexture(iconSrc);
        icon
          .setPosition(world.x + WORLD_TILE - 12, world.y - 4)
          .setDepth(DEPTHS.ENTITY_BASE + world.rowY + 1);
        // [TornadoPlot.tsx] 12 wide at the tile's top-right, top -4: the
        // native art re-centres on that slot [core/pixelArt.ts].
        icon.x += nativeScale(icon, 12);
      }
      return;
    }
    this.clearWeatherIcon(objects);

    const crop = plot.crop;
    if (!crop) {
      this.setArt(objects, world, SOIL_IMAGES[biome].regular, ART_TOP_OFFSET);
      this.clearBar(objects);
      this.syncCornerIcons(objects, plot, world);
      return;
    }

    const windows = [
      ...getPlotWindows(),
      ...getCropFertiliserWindows(plot.fertiliser),
    ];
    const metrics = getHarvestMetrics({
      cropName: crop.name,
      plot,
      plantedAt: crop.plantedAt,
    });
    // Work banked before a landscaping lift counts toward the displayed
    // growth, not toward the remaining time [FertilePlot.tsx].
    const bankedMs = crop.boostedTime ?? 0;
    const spec = {
      startedAt: metrics.startAt,
      baseDurationMs: metrics.baseDurationMs,
      bankedMs,
      windows,
      stageFractions: [0.25, 0.5, 1],
    };
    // Windowed ready time derived live from the boost windows [useNodeTimer].
    const readyAt = readNodeTimer(spec, Date.now()).readyAt;
    objects.growing = { crop: crop.name, spec };

    const applyStage = () => {
      const progress = readNodeTimer(spec, Date.now()).progress * 100;
      const stage = getGrowthStage(crop.name, progress) ?? "seedling";
      this.setArt(
        objects,
        world,
        CROP_LIFECYCLE[biome][crop.name][stage],
        ART_TOP_OFFSET,
      );
      return progress;
    };

    applyStage();
    objects.unregisterClock = this.scene.clock.register(
      `crop-${id}`,
      spec,
      () => {
        // A crop turning ready can move the tutorial harvest arrow; the pass
        // runs once on the next update however many plots ripen together.
        if (applyStage() >= 100) this.tutorialDirty = true;
      },
    );

    // In-scene progress bar under the growing crop [FertilePlot.tsx].
    objects.timing = {
      startedAt: metrics.startAt,
      baseDurationMs: metrics.baseDurationMs,
      bankedMs,
      windows,
    };
    if (
      this.bridge.ui.get().showTimers &&
      readyAt > Date.now() &&
      metrics.harvestSeconds > 0
    ) {
      objects.bar ??= new ProgressBarSprite(this.scene, {
        x: world.x,
        y: world.y + 9,
        formatLength: "short",
        depth: DEPTHS.ENTITY_BASE + world.rowY + 0.5,
      });
      objects.bar.setPosition(world.x, world.y + 9);
      this.updateBar(objects);
    } else {
      objects.bar?.destroy();
      objects.bar = undefined;
    }

    this.syncCornerIcons(objects, plot, world);
  }

  /**
   * [Plot.tsx] the tutorial arrow: a single click icon walks the first crops
   * one plot at a time, gated on the farm-wide nudge. The target is resolved
   * once per pass, not per plot.
   */
  private syncTutorialIcons() {
    const game = this.gameState();
    const nudge = getTutorialNudge(game);
    const now = Date.now();
    const target =
      nudge === "harvest-plot"
        ? getTutorialHarvestPlot({ game, now })
        : nudge === "plant-plot"
          ? getTutorialPlantPlot({ game })
          : undefined;

    for (const [id, objects] of this.plots) {
      this.syncTutorialIcon(
        id,
        objects,
        game.crops[id],
        id === target && objects.arrowEligible,
      );
    }
  }

  private syncTutorialIcon(
    id: string,
    objects: PlotObjects,
    plot: GameState["crops"][string] | undefined,
    wanted: boolean,
  ) {
    if (!wanted || !plot) {
      objects.tutorialTween?.remove();
      objects.tutorialTween = undefined;
      objects.tutorialIcon?.destroy();
      objects.tutorialIcon = undefined;
      return;
    }

    const src = SUNNYSIDE.icons.click_icon;
    const world = plotWorld(plot);
    // 18px, right -8 / top 6 of the tile, pulsating.
    const x = world.x + WORLD_TILE + 8 - 18;
    const y = world.y + 6;
    const depth = DEPTHS.ENTITY_BASE + world.rowY + 2;

    // Built under the other animations setting: rebuild it.
    if (
      objects.tutorialIcon &&
      !!objects.tutorialTween !== this.bridge.ui.get().showAnimations
    ) {
      objects.tutorialTween?.remove();
      objects.tutorialTween = undefined;
      objects.tutorialIcon.destroy();
      objects.tutorialIcon = undefined;
    }
    if (objects.tutorialIcon) {
      objects.tutorialIcon.setPosition(x, y).setDepth(depth);
      return;
    }
    if (!this.scene.textures.exists(src)) return;

    const icon = this.scene.add
      .image(x, y, src)
      .setOrigin(0, 0)
      .setDepth(depth);
    nativeScale(icon, 18);
    // [Plot.tsx] the arrow is its own click target (onClick → the plot's
    // onClick) and overhangs the tile to the right, so a tap on the hand
    // acts on THIS plot, not on the neighbour underneath it.
    makeClickable(this.scene, icon, () => this.onPlotClick(id), {
      onHoverChange: (hovered) =>
        this.bridge.hover.set(hovered ? { type: "crop", id } : null),
      glow: () => this.plots.get(id)?.art,
    });
    // [Plot.tsx:377] animate-pulsate, ungated.
    objects.tutorialTween = pulsate(this.scene, icon);
    objects.tutorialIcon = icon;
  }

  private clearBar(objects: PlotObjects) {
    objects.bar?.destroy();
    objects.bar = undefined;
    objects.timing = undefined;
    this.clearCornerIcons(objects);
  }

  private clearWeatherIcon(objects: PlotObjects) {
    objects.weatherIcon?.destroy();
    objects.weatherIcon = undefined;
  }

  private clearCornerIcons(objects: PlotObjects) {
    objects.cornerIcons.forEach((icon) => icon.destroy());
    objects.cornerIcons = [];
  }

  /**
   * [FertilePlot.tsx] plot status icons, packed into the four corners
   * clockwise from the top-left. Game-layer rendering, so Phaser.
   */
  private syncCornerIcons(
    objects: PlotObjects,
    plot: GameState["crops"][string],
    world: { x: number; y: number; rowY: number },
  ) {
    // [FertilePlot.tsx] drawn whatever the plot holds: weather, bees and
    // fertiliser show on an empty or ready plot too.
    this.clearCornerIcons(objects);

    const game = this.gameState();
    const calendarEvent = getActiveCalendarEvent({ calendar: game.calendar });
    const weatherIcon =
      calendarEvent === "insectPlague" && !game.calendar.insectPlague?.protected
        ? locust
        : calendarEvent === "sunshower"
          ? sunshower
          : undefined;

    const fertiliser = plot.fertiliser?.name;
    const fertiliserIcons =
      fertiliser === "Sprout Mix"
        ? [powerup]
        : fertiliser === "Rapid Root"
          ? [SUNNYSIDE.icons.stopwatch]
          : fertiliser === "Sproutroot Surprise"
            ? [powerup, SUNNYSIDE.icons.stopwatch]
            : [];

    const icons: { src: string; size: number }[] = [
      ...(weatherIcon ? [{ src: weatherIcon, size: 10 }] : []),
      ...(plot.beeSwarm ? [{ src: bee, size: 8 }] : []),
      ...fertiliserIcons.map((src) => ({ src, size: 6 })),
    ];

    // Corner order: TL, TR, BR, BL (overflow shares the last corner).
    icons.forEach((icon, index) => {
      const corner = Math.min(index, 3);
      const image = this.scene.add
        .image(0, 0, icon.src)
        .setOrigin(0, 0)
        .setDepth(DEPTHS.ENTITY_BASE + world.rowY + 1);
      // UI icons at the DOM's exact width [FertilePlot.tsx], not native
      // size — a 16px stopwatch at native size swamped the plot.
      fitWidth(image, icon.size);
      const w = icon.size;
      const h = image.displayHeight;
      const positions = [
        { x: world.x, y: world.y - 2 },
        { x: world.x + WORLD_TILE + 2 - w, y: world.y - 2 },
        { x: world.x + WORLD_TILE - w, y: world.y + WORLD_TILE - 9 - h },
        { x: world.x, y: world.y + WORLD_TILE - 9 - h },
      ];
      image.setPosition(positions[corner].x, positions[corner].y);
      objects.cornerIcons.push(markPhotoUi(image));
    });
  }

  /** Recompute fill + time text from the plot's timing (useNodeTimer maths). */
  private updateBar(objects: PlotObjects) {
    const timing = objects.timing;
    if (!timing || !objects.bar) return;

    const now = Date.now();
    const readyAt = computeReadyAt({
      startedAt: timing.startedAt,
      baseDurationMs: timing.baseDurationMs,
      windows: timing.windows,
    });

    if (now >= readyAt) {
      this.clearBar(objects);
      return;
    }

    // Weather that is forecast but has not begun is left out of the time
    // shown [useNodeTimer countdownSeconds].
    const shownReadyAt = computeReadyAt({
      startedAt: timing.startedAt,
      baseDurationMs: timing.baseDurationMs,
      windows: timing.windows.filter((window) => window.from <= now),
    });
    const countdownSeconds = Math.max((shownReadyAt - now) / 1000, 0);
    // Fill is measured in WORK, with any banked work folded into both sides
    // [FertilePlot.tsx growPercentage].
    const workDoneMs = workAccruedAt({
      startedAt: timing.startedAt,
      at: now,
      windows: timing.windows,
    });
    const percentage = Math.min(
      Math.max(
        ((timing.bankedMs + workDoneMs) /
          (timing.baseDurationMs + timing.bankedMs)) *
          100,
        0,
      ),
      100,
    );
    objects.bar.set(percentage, countdownSeconds);
  }

  /** Tick the visible progress bars once a second. */
  update(_time: number, delta: number) {
    if (this.tutorialDirty) {
      this.tutorialDirty = false;
      this.syncTutorialIcons();
    }
    this.tickSweep();
    if (!this.secondElapsed(delta)) return;
    this.tickNow = Date.now();
    for (const objects of this.plots.values()) {
      this.updateBar(objects);
    }
    // [Plot.tsx useNow live] a weather event's 24h window, a Great Freeze
    // lock or a well upgrade ending flips plots with no state change.
    if (
      this.drawnFarm &&
      this.timeKey(this.gameState(), Date.now()) !== this.drawnFarm.timeKey
    ) {
      void this.sync(this.bridge.select((state) => this.selector(state)));
    }
  }

  /**
   * [FertilePlot.tsx] cursor-pointer + highlight only on an empty or ready
   * plot, or while applying fertiliser; a growing crop offers neither.
   * NonFertile and weather plots always do.
   */
  private plotAffordance(id: string): Affordance {
    const growing = this.plots.get(id)?.growing;
    if (!growing) return "pointer";
    const progress = readNodeTimer(growing.spec, Date.now()).progress * 100;
    if (getGrowthStage(growing.crop, progress) === "ready") return "pointer";
    const selected = this.bridge.ui.get().selectedItem;
    const fertilised = !!this.gameState().crops[id]?.fertiliser;
    return !!selected && selected in CROP_COMPOST && !fertilised
      ? "pointer"
      : "default";
  }

  /** See FarmInputs.timeKey. */
  private timeKey(game: GameState, now: number) {
    const event = getActiveCalendarEvent({ calendar: game.calendar }) ?? "";
    const frozen = getGreatFreezeLock({ game, now })?.plotIds.join() ?? "";
    const supported = getSupportedPlots({
      wellLevel: game.waterWell.level,
      buildings: game.buildings,
      upgradeReadyAt: game.waterWell.upgradeReadyAt ?? 0,
      createdAt: now,
      island: game.island.type,
    });
    return `${event}|${frozen}|${supported}`;
  }

  private setArt(
    objects: PlotObjects,
    world: { x: number; y: number; rowY: number },
    texture: string,
    topOffset: number,
  ) {
    objects.art.setTexture(texture);
    objects.art.setPosition(world.x, world.y + topOffset);
    objects.art.setScale(WORLD_TILE / objects.art.width);
  }

  /** Port of Plot.tsx's onClick, dispatching the same events. */
  private onPlotClick(id: string) {
    const machine = this.bridge.select((state) => state);
    const game = machine.context.state;
    const plot = game.crops[id];
    if (!plot) return;

    const now = Date.now();

    // [Plot.tsx] fertility is checked first (NonFertilePlot), then the
    // weather-destroyed plots open the affected modal.
    const fertile = isPlotFertile({
      plotIndex: id,
      crops: game.crops,
      wellLevel: game.waterWell.level,
      buildings: game.buildings,
      upgradeReadyAt: game.waterWell.upgradeReadyAt ?? 0,
      createdAt: now,
      island: game.island.type,
    });
    if (!fertile) {
      this.bridge.farmModal.open("nonFertilePlot");
      return;
    }

    const weather = getAffectedWeather({ id, game, createdAt: now });
    if (
      weather === "tornado" ||
      weather === "tsunami" ||
      weather === "greatFreeze"
    ) {
      this.bridge.farmModal.open("weatherPlot", { event: weather });
      return;
    }

    const seed = this.bridge.ui.get().selectedItem as SeedName | undefined;
    const crop = plot.crop;
    const fertiliser = plot.fertiliser;

    const readyToHarvest =
      !!crop && isReadyToHarvest(now, crop, CROPS[crop.name], game, fertiliser);
    const wantsToPlant = !crop && !!seed && isCropSeed(seed);

    // Double-click buffer (Plot.tsx): harvest -> plant flows skip it. The
    // DOM reads its 1s live clock here, so any repeat click within the same
    // tick is dropped; the renderer's once-a-second clock stands in for it.
    const tickNow = this.tickNow || now;
    const lastClick = this.clickedAt.get(id) ?? 0;
    if (lastClick > 0 && tickNow - lastClick < 100 && !wantsToPlant) return;
    this.clickedAt.set(id, tickNow);

    // Chest reward on a ready crop.
    if (crop && readyToHarvest) {
      const expectedReward = this.expectedReward(machine, crop);

      if (expectedReward) {
        const seasoned = isSeasonedPlayer({
          game,
          verified: machine.context.verified,
          now,
        });
        if (!seasoned) {
          this.openChest(id);
          return;
        }
        this.harvestCrop(id);
        return;
      }
    }

    // Apply fertiliser.
    if (!readyToHarvest && seed && seed in CROP_COMPOST) {
      this.bridge.dispatch({
        type: "plot.fertilised",
        plotID: id,
        fertiliser: seed,
      });
      playActionSound("fertilise");
      return;
    }

    // Plant. Like the DOM plot, dispatch unconditionally — the plant handler
    // is the authority on what's plantable; guarding here silently ate clicks
    // for seed types the isCropSeed narrowing doesn't cover.
    if (!crop) {
      if (
        seed &&
        isCropSeed(seed) &&
        seed !== CHAPTER_CROP_WEEK_SEED &&
        !SEASONAL_SEEDS[game.season.season].includes(seed)
      ) {
        this.bridge.farmModal.open("seasonalSeed");
      }

      this.plantSeed(id, seed);
      return;
    }

    if (readyToHarvest) {
      this.harvestCrop(id);
    }
  }

  /** The chest a ready crop holds, if any [Plot.tsx onClick]. */
  private expectedReward(
    machine: MachineState,
    crop: NonNullable<GameState["crops"][string]["crop"]>,
  ) {
    const game = machine.context.state;
    const counter = game.farmActivity[`${crop.name} Harvested`] ?? 0;
    return (
      crop.reward ??
      getReward({
        crop: crop.name,
        skills: game.bumpkin?.skills ?? {},
        prngArgs: { farmId: machine.context.farmId, counter },
      }).reward
    );
  }

  /** The chest prompt a ready crop's reward opens [Plot.tsx onClick]. */
  private openChest(id: string) {
    const machine = this.bridge.select((state) => state);
    const crop = machine.context.state.crops[id]?.crop;
    const reward = crop && this.expectedReward(machine, crop);
    if (!crop || !reward) return;
    this.bridge.chestReward.set({
      anchorId: cropAnchorId(id),
      reward,
      collectedItem: crop.name,
      onResult: (success) => {
        this.bridge.chestReward.set(null);
        if (success) this.harvestCrop(id);
      },
    });
  }

  /** The planting half of Plot.tsx's onClick. */
  private plantSeed(id: string, seed: SeedName | undefined) {
    const newState = this.bridge.dispatch({
      type: "seed.planted",
      index: id,
      item: seed,
      cropId: uuidv4().slice(0, 8),
    });
    playSound("plant");

    const planted =
      newState.context.state.farmActivity?.["Sunflower Planted"] ?? 0;
    if (planted === 1) {
      gameAnalytics.trackMilestone({
        event: "Tutorial:SunflowerPlanted:Completed",
      });
    }
    // [Plot.tsx] with the first field replanted, the blacksmith offers a
    // scarecrow. Keyed on the exact planting so it only ever fires once.
    if (
      newState.context.state.island.type === "basic" &&
      getTotalCropsPlanted(newState.context.state) === TUTORIAL_PLOT_COUNT &&
      !newState.context.state.inventory["Basic Scarecrow"]
    ) {
      this.bridge.openModal("BLACKSMITH");
    }
  }

  // --- Sweep: hold a plot, then drag to harvest, plant or fertilise ---

  private attachSweepInput() {
    const input = this.scene.input;
    // Scene-level events follow the objects' own, so the pointerdown that
    // starts a hold reaches here too: only ANOTHER pointer (a pinch) ends it.
    const onDown = (pointer: Phaser.Input.Pointer) => {
      const held = this.sweep?.pointer ?? this.sweepHold?.pointer;
      if (held && held !== pointer) this.endSweep();
    };
    const onMove = (pointer: Phaser.Input.Pointer) => {
      if (this.sweep?.pointer === pointer) this.sweepTo(pointer);
    };
    // After the plots' own pointerup: the release of a sweep is not a tap
    // [core/clickable.ts reads farmCamera.isPanning], and only then ends it.
    const onUp = (pointer: Phaser.Input.Pointer) => {
      const held = this.sweep?.pointer ?? this.sweepHold?.pointer;
      if (held === pointer) this.endSweep();
    };
    input.on(Phaser.Input.Events.POINTER_DOWN, onDown);
    input.on(Phaser.Input.Events.POINTER_MOVE, onMove);
    input.on(Phaser.Input.Events.POINTER_UP, onUp);
    input.on(Phaser.Input.Events.POINTER_UP_OUTSIDE, onUp);
    return () => {
      input.off(Phaser.Input.Events.POINTER_DOWN, onDown);
      input.off(Phaser.Input.Events.POINTER_MOVE, onMove);
      input.off(Phaser.Input.Events.POINTER_UP, onUp);
      input.off(Phaser.Input.Events.POINTER_UP_OUTSIDE, onUp);
    };
  }

  /** A press landed on a plot: if it rests there, it becomes a sweep. */
  private holdForSweep(id: string, pointer: Phaser.Input.Pointer) {
    this.endSweep();
    if (pointer.button !== 0) return;
    if (this.scene.landscapingActive || this.scene.visitingActive) return;
    const downTime = pointer.downTime;
    // Wall time: the scene clock is capped per frame and pauses with the tab.
    const timer = window.setTimeout(() => {
      this.sweepHold = undefined;
      if (this.destroyed) return;
      if (!pointer.isDown || pointer.downTime !== downTime) return;
      // A press that moved is a pan (or about to be one), not a hold.
      if (this.scene.farmCamera.isPanning) return;
      if (pointer.getDistance() > PAN_DEAD_ZONE_CSS_PX * DPR) return;
      if (!this.scene.input.enabled) return;
      if (this.scene.landscapingActive || this.scene.visitingActive) return;
      this.startSweep(id, pointer);
    }, SWEEP_HOLD_MS);
    this.sweepHold = { timer, pointer, downTime };
  }

  private startSweep(id: string, pointer: Phaser.Input.Pointer) {
    const selected = this.bridge.ui.get().selectedItem;
    const seed = selected as SeedName | undefined;
    const fertiliser =
      selected && selected in CROP_COMPOST
        ? (selected as CropCompostName)
        : undefined;
    // Same order as a tap [onPlotClick]: a ready crop harvests even with a
    // fertiliser in hand. A crop whose chest is opened by hand is a tap, not
    // the start of a sweep.
    const mode =
      this.canSweepHarvest(id) === true
        ? "harvest"
        : this.canSweepFertilise(id, fertiliser)
          ? "fertilise"
          : this.canSweepPlant(id, seed)
            ? "plant"
            : undefined;
    // Nothing a sweep could do here: the release stays an ordinary tap.
    if (!mode) return;

    const point = this.scene.cameras.main.getWorldPoint(pointer.x, pointer.y);
    const sweep: Sweep = {
      mode,
      seed: mode === "plant" ? seed : undefined,
      fertiliser: mode === "fertilise" ? fertiliser : undefined,
      pointer,
      last: { x: point.x, y: point.y },
    };
    this.sweep = sweep;
    this.scene.farmCamera.pressClaimed = true;
    this.bridge.hover.set(null);
    void this.showSweepIcon(sweep);
    this.sweepPlot(id);
  }

  private endSweep() {
    if (this.sweepHold) {
      window.clearTimeout(this.sweepHold.timer);
      this.sweepHold = undefined;
    }
    if (!this.sweep) return;
    this.sweep.icon?.destroy();
    this.sweep = undefined;
    this.scene.farmCamera.pressClaimed = false;
  }

  /**
   * The held item: the crop the sweep plants (a cabbage, not its seed
   * packet), the fertiliser it spreads, or the basket it harvests into.
   */
  private async showSweepIcon(sweep: Sweep) {
    const plantedItem = sweep.seed
      ? (SEEDS[sweep.seed].yield ?? sweep.seed)
      : undefined;
    const texture =
      sweep.mode === "plant" && plantedItem
        ? ITEM_DETAILS[plantedItem].image
        : sweep.mode === "fertilise" && sweep.fertiliser
          ? ITEM_DETAILS[sweep.fertiliser].image
          : SUNNYSIDE.icons.basket;
    queueImage(this.scene, texture);
    await runLoader(this.scene);
    if (this.destroyed || this.sweep !== sweep) return;
    if (!this.scene.textures.exists(texture)) return;
    sweep.icon = this.scene.add
      .image(0, 0, texture)
      .setOrigin(0.5, 1)
      .setDepth(DEPTHS.ALWAYS_ON_TOP + 1);
    this.placeSweepIcon(sweep);
  }

  private placeSweepIcon(sweep: Sweep) {
    if (!sweep.icon) return;
    const { pointer } = sweep;
    const point = this.scene.cameras.main.getWorldPoint(pointer.x, pointer.y);
    const lift = pointer.wasTouch
      ? SWEEP_ICON_LIFT.touch
      : SWEEP_ICON_LIFT.mouse;
    sweep.icon.setPosition(Math.round(point.x), Math.round(point.y - lift));
  }

  /** Per frame: the icon follows the hand, and a lost release ends it. */
  private tickSweep() {
    const sweep = this.sweep;
    if (!sweep) return;
    // A modal opening mid-press disables input and swallows the release.
    if (
      !sweep.pointer.isDown ||
      !this.scene.input.enabled ||
      this.scene.landscapingActive ||
      this.scene.visitingActive
    ) {
      this.endSweep();
      return;
    }
    this.placeSweepIcon(sweep);
  }

  private sweepTo(pointer: Phaser.Input.Pointer) {
    const sweep = this.sweep;
    if (!sweep) return;
    const point = this.scene.cameras.main.getWorldPoint(pointer.x, pointer.y);
    const from = sweep.last;
    const dx = point.x - from.x;
    const dy = point.y - from.y;
    const steps = Math.max(1, Math.ceil(Math.hypot(dx, dy) / SWEEP_SAMPLE_PX));
    for (let step = 1; step <= steps && this.sweep === sweep; step += 1) {
      const id = this.plotAt(
        from.x + (dx * step) / steps,
        from.y + (dy * step) / steps,
      );
      if (id && id !== sweep.missed) this.sweepPlot(id);
    }
    sweep.last = { x: point.x, y: point.y };
    this.placeSweepIcon(sweep);
  }

  private plotAt(x: number, y: number) {
    for (const [id, { zone }] of this.plots) {
      if (
        x >= zone.x &&
        x < zone.x + WORLD_TILE &&
        y >= zone.y &&
        y < zone.y + WORLD_TILE
      ) {
        return id;
      }
    }
    return undefined;
  }

  /** Harvest, plant or fertilise one plot the sweep passed over, if it can. */
  private sweepPlot(id: string) {
    const sweep = this.sweep;
    if (!sweep) return;
    const can =
      sweep.mode === "harvest"
        ? this.canSweepHarvest(id)
        : sweep.mode === "fertilise"
          ? this.canSweepFertilise(id, sweep.fertiliser)
          : this.canSweepPlant(id, sweep.seed);
    if (can === "chest") {
      // The sweep stops at a chest, which opens as it does on a tap.
      this.endSweep();
      this.openChest(id);
      return;
    }
    if (!can) {
      sweep.missed = id;
      return;
    }
    sweep.missed = undefined;
    try {
      if (sweep.mode === "harvest") this.harvestCrop(id);
      else if (sweep.mode === "fertilise" && sweep.fertiliser) {
        this.fertilisePlot(id, sweep.fertiliser);
      } else this.plantSeed(id, sweep.seed);
    } catch (error) {
      // A reducer that rejects the action throws out of bridge.dispatch.
      // oxlint-disable-next-line no-console
      console.error("[farmEngine] sweep action failed", error);
      this.endSweep();
    }
  }

  /**
   * A plot a sweep may harvest: a ready crop the harvest handler accepts.
   * "chest" when its reward has to be opened by hand first.
   */
  private canSweepHarvest(id: string): boolean | "chest" {
    const machine = this.bridge.select((state) => state);
    const game = machine.context.state;
    const plot = game.crops[id];
    const crop = plot?.crop;
    if (!crop || !this.plots.get(id)?.drawnFrom?.fertile) return false;
    const now = Date.now();
    if (!isReadyToHarvest(now, crop, CROPS[crop.name], game, plot.fertiliser)) {
      return false;
    }
    if (getAffectedWeather({ id, game, createdAt: now })) return false;
    return !this.expectedReward(machine, crop) ||
      isSeasonedPlayer({ game, verified: machine.context.verified, now })
      ? true
      : "chest";
  }

  /**
   * A plot a sweep may plant `seed` in: everything the plant handler checks,
   * so a sweep never dispatches a planting it would reject.
   */
  private canSweepPlant(id: string, seed: SeedName | undefined) {
    const game = this.gameState();
    const plot = game.crops[id];
    if (!plot || plot.crop || !this.plots.get(id)?.drawnFrom?.fertile) {
      return false;
    }
    if (!seed || !isCropSeed(seed)) return false;
    if (!game.inventory[seed]?.gte(1)) return false;
    const now = Date.now();
    const inSeason =
      seed === CHAPTER_CROP_WEEK_SEED
        ? hasChapterCropWeekAccess(game, now)
        : SEASONAL_SEEDS[game.season.season].includes(seed);
    if (!inSeason) return false;
    const weather = getAffectedWeather({ id, game, createdAt: now });
    return !weather || weather === "insectPlague";
  }

  /**
   * A plot a sweep may fertilise: everything the fertilise handler checks
   * (placed, unfertilised, not ready, fertiliser in stock), plus what a tap
   * checks first (fertile, not destroyed by weather).
   */
  private canSweepFertilise(
    id: string,
    fertiliser: CropCompostName | undefined,
  ) {
    if (!fertiliser) return false;
    const game = this.gameState();
    const plot = game.crops[id];
    if (!plot || plot.fertiliser || !this.plots.get(id)?.drawnFrom?.fertile) {
      return false;
    }
    if (plot.x === undefined || plot.y === undefined) return false;
    if (!game.inventory[fertiliser]?.gte(1)) return false;
    const now = Date.now();
    const crop = plot.crop;
    if (crop && isReadyToHarvest(now, crop, CROPS[crop.name], game)) {
      return false;
    }
    const weather = getAffectedWeather({ id, game, createdAt: now });
    return !weather || weather === "insectPlague";
  }

  /** The fertilising half of Plot.tsx's onClick. */
  private fertilisePlot(id: string, fertiliser: CropCompostName) {
    this.bridge.dispatch({
      type: "plot.fertilised",
      plotID: id,
      fertiliser,
    });
  }

  /** Port of Plot.tsx's harvestCrop. */
  private harvestCrop(id: string) {
    const machine = this.bridge.select((state) => state);
    const game = machine.context.state;
    const plot = game.crops[id];
    const crop = plot?.crop;
    if (!crop) return;

    const counter = game.farmActivity[`${crop.name} Harvested`] ?? 0;
    const newState = this.bridge.dispatch({
      type: "crop.harvested",
      index: id,
    });

    const amount =
      crop.amount ??
      getCropYieldAmount({
        crop: crop.name,
        game,
        plot,
        createdAt: Date.now(),
        prngArgs: { farmId: machine.context.farmId, counter },
      }).amount;

    if (amount >= 10) playActionSound("harvest_bumper");
    else playSound("harvest");

    const { showAnimations } = this.bridge.ui.get();

    if (showAnimations && amount >= 10) {
      void this.playProcAnimation(id, crop.name);
    }

    if (newState.context.state.farmActivity?.["Sunflower Harvested"] === 1) {
      gameAnalytics.trackMilestone({
        event: "Tutorial:SunflowerHarvested:Completed",
      });
    }

    // [Plot.tsx] once the last of the first Sunflowers is in, Betty sends the
    // player off to deliver them.
    if (
      crop.name === "Sunflower" &&
      newState.context.state.island.type === "basic" &&
      (newState.context.state.farmActivity?.["Sunflower Harvested"] ?? 0) ===
        TUTORIAL_PLOT_COUNT
    ) {
      this.bridge.openModal("FIRST_DELIVERY");
    }

    // [Plot.tsx] the last of the first Rhubarb is Bruce's cue. `game` is the
    // state before the harvest, so it fires exactly once.
    if (
      crop.name === "Rhubarb" &&
      isHarvestingFirstRhubarb(game) &&
      (newState.context.state.farmActivity?.["Rhubarb Harvested"] ?? 0) >=
        TUTORIAL_RHUBARB_COUNT
    ) {
      this.bridge.openModal("FIREPIT");
    }

    if (showAnimations) {
      const world = plotWorld(plot);
      playYieldFloat(this.scene, {
        x: world.x + 16 * 0.4,
        y: world.y - 2,
        amount,
        color: getYieldColour(amount),
        depth: world.y + 100_000,
      });
    }
  }

  /** The harvest firework spritesheet, at the DOM's (-10, -23) offset. */
  private async playProcAnimation(id: string, cropName: CropName) {
    const plot = this.bridge.select((state) => state.context.state.crops[id]);
    if (!plot) return;

    const sheet = HARVEST_PROC_ANIMATION.sprites[cropName];
    queueSpritesheet(this.scene, sheet, {
      frameWidth: HARVEST_PROC_ANIMATION.size,
      frameHeight: HARVEST_PROC_ANIMATION.size,
    });
    await runLoader(this.scene);
    if (this.destroyed) return;

    const animKey = `${sheet}-proc`;
    if (!this.scene.anims.exists(animKey)) {
      this.scene.anims.create({
        key: animKey,
        frames: this.scene.anims.generateFrameNumbers(sheet, {
          start: 0,
          end: HARVEST_PROC_ANIMATION.steps - 1,
        }),
        frameRate: HARVEST_PROC_ANIMATION.fps,
      });
    }

    const world = plotWorld(plot);
    const sprite = this.scene.add
      .sprite(world.x - 10, world.y - 23, sheet)
      .setOrigin(0, 0)
      .setDepth(DEPTHS.ENTITY_BASE + world.rowY + 1);
    sprite.play(animKey);
    sprite.once(Phaser.Animations.Events.ANIMATION_COMPLETE, () =>
      sprite.destroy(),
    );
  }

  private gameState(): GameState {
    return this.bridge.select((state) => state.context.state);
  }

  protected onDestroy() {
    this.cancelWellUpgrade?.();
    this.cancelWellUpgrade = undefined;
    this.movingUnsubscribe?.();
    this.movingUnsubscribe = undefined;
    this.unregisterMovable?.();
    this.endSweep();
    this.detachSweepInput?.();
    this.detachSweepInput = undefined;
    this.drawnFarm = undefined;
    for (const [id, objects] of this.plots) {
      objects.unregisterClock?.();
      objects.art.destroy();
      objects.zone.destroy();
      objects.bar?.destroy();
      objects.tutorialTween?.remove();
      objects.tutorialIcon?.destroy();
      this.clearCornerIcons(objects);
      this.clearWeatherIcon(objects);
      this.bridge.anchors.removeAnchor(cropAnchorId(id));
    }
    this.plots.clear();
    this.clickedAt.clear();
  }
}
