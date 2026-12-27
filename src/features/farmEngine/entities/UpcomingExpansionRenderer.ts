import { getTutorialNudge } from "features/island/lib/tutorialNudge";
import { callAtWallTime } from "../core/wallClock";
import type Phaser from "phaser";
import confetti from "canvas-confetti";
import { SUNNYSIDE } from "assets/sunnyside";
import { PIXEL_SCALE } from "features/game/lib/constants";
import type { MachineState } from "features/game/lib/gameMachine";
import type { GameState, IslandType } from "features/game/types/game";
import {
  EXPANSION_ORIGINS,
  LAND_SIZE,
} from "features/game/expansion/lib/constants";
import { expansionRequirements } from "features/game/events/landExpansion/expandLand";
import { craftingRequirementsMet } from "features/game/lib/craftingRequirement";
import Decimal from "decimal.js-light";
import coinsIcon from "assets/icons/coins.webp";
import { ITEM_DETAILS } from "features/game/types/images";
import { getExpansionCoinCostWithVip } from "features/game/lib/vipAccess";
import {
  getAscensionLevel,
  meetsLevelRequirement,
} from "features/game/lib/level";
import { getKeys } from "lib/object";
import { formatNumber } from "lib/utils/formatNumber";
import { playActionSound } from "lib/utils/actionSounds";
import { translate } from "lib/i18n/translate";
import { queueImage, runLoader } from "../core/assets";
import { fitWidth, nativeScale } from "../core/pixelArt";
import { queueArt, resolveArtObject } from "../core/animated";
import { makeClickable } from "../core/clickable";
import { pulsate } from "../core/juice";
import { ProgressBarSprite } from "../components/ProgressBarSprite";
import { LabelChip } from "../components/LabelSprite";
import { LabelBadge } from "../components/LabelBadge";
import { gridToWorld, WORLD_TILE } from "../core/coordinates";
import { DEPTHS } from "../core/depths";
import { EntityRenderer } from "./EntityRenderer";

// How long after a build finishes its "ready" sound still makes sense
const READY_SOUND_WINDOW_MS = 2000;

/**
 * The next piece of land [UpcomingExpansion.tsx]: the expand icon when idle
 * (with its requirement label chips), the pontoon + progress bar while
 * construction runs, the completed land + reveal marker when done — all
 * game-layer content, all Phaser. Clicks open React modals via the bridge.
 */

type ChipSpec = {
  icon: string;
  text: string;
  /** Met: a box-less label with a tick; short: a red `danger` label. */
  met: boolean;
  textColor?: string;
};

/**
 * [UpcomingExpansion.tsx ExpandIcon] what the labels under the icon say. Part
 * of the slice, so they follow the inventory, coins and level the way the DOM
 * re-render did (the tutorial's "0/3 Wood" ticks up as trees fall).
 */
type LabelsSpec = {
  /** The chip row (tutorial expansions only; it takes its row even empty). */
  chips: ChipSpec[] | null;
  badge?: { text: string; icon: string };
};

type Slice = {
  landscaping: boolean;
  basicLand: number;
  islandType: IslandType;
  construction: GameState["expansionConstruction"];
  hasRequirements: boolean;
  showHelper: boolean;
  labels: LabelsSpec | null;
};

/**
 * The icon / pontoon / land-complete layout, i.e. all but the labels; with
 * whether construction has finished, which the wall-clock re-sync flips.
 */
const layoutKey = (slice: Slice, now: number) =>
  JSON.stringify({
    ...slice,
    labels: undefined,
    constructionReady:
      !!slice.construction && slice.construction.readyAt <= now,
  });

const labelsOf = (
  game: GameState,
  requirements: NonNullable<
    ReturnType<typeof expansionRequirements>["requirements"]
  >,
  coinCost: number,
): LabelsSpec => {
  // [ExpandIcon] the coin / item chips and level lock through the tutorial
  // expansions, then a single "Expand" label.
  if (game.inventory["Basic Land"]?.lte(5)) {
    const chips: ChipSpec[] = [];
    if (requirements.coins) {
      chips.push({
        icon: coinsIcon,
        text: `${formatNumber(coinCost)}`,
        met: game.coins >= coinCost,
      });
    }
    for (const name of getKeys(requirements.resources ?? {})) {
      if (name === "Gem") continue;
      const required = requirements.resources[name] ?? 0;
      const have = game.inventory[name] ?? new Decimal(0);
      chips.push({
        icon: ITEM_DETAILS[name].image,
        text: `${formatNumber(have)}/${formatNumber(required)}`,
        met: have.gte(required),
        // [ExpandIcon] item labels pass textColor "white".
        textColor: "#ffffff",
      });
    }
    const playerLevel = getAscensionLevel({
      experience: game.bumpkin.experience ?? 0,
      ascensionLevel: game.island.ascensionLevel ?? 0,
    });
    const badge = meetsLevelRequirement(playerLevel, requirements.bumpkinLevel)
      ? undefined
      : {
          text: `${translate("lvl")} ${requirements.bumpkinLevel.level}`,
          icon: SUNNYSIDE.icons.lock,
        };
    return { chips, badge };
  }

  const canExpand = craftingRequirementsMet(game, {
    ...requirements,
    coins: coinCost,
  });
  return {
    chips: null,
    badge: {
      text: translate("expand"),
      icon: canExpand ? SUNNYSIDE.icons.confirm : SUNNYSIDE.icons.cancel,
    },
  };
};

const BLOCK_TILES = LAND_SIZE; // the 6x6 expansion block

export class UpcomingExpansionRenderer extends EntityRenderer<Slice> {
  private objects: Phaser.GameObjects.GameObject[] = [];
  private tweens: Phaser.Tweens.Tween[] = [];
  private cancelReadyTimer: (() => void) | undefined;
  private pontoonBar: ProgressBarSprite | undefined;
  private pontoonTiming: { createdAt: number; readyAt: number } | undefined;
  private chips: (LabelChip | LabelBadge | Phaser.GameObjects.Image)[] = [];
  /** A reveal was sent; cleared by the next sync's rebuild. */
  private revealing = false;

  // Derived from several farm-wide checks; nothing here needs to react
  // within the same frame as the tap that changed it.
  protected selectorIntervalMs = 250;

  selector(state: MachineState): Slice {
    const game = state.context.state;
    const basicLand = game.inventory["Basic Land"]?.toNumber() ?? 3;
    const now = Date.now();
    // One requirements derivation per slice [UpcomingExpansion.tsx].
    const { requirements } = expansionRequirements({ game, now });

    // [UpcomingExpansion.tsx] canExpand checks the VIP-discounted coins.
    const coinCost = requirements
      ? getExpansionCoinCostWithVip({ coins: requirements.coins, game, now })
      : 0;
    const canExpand = craftingRequirementsMet(
      game,
      requirements ? { ...requirements, coins: coinCost } : requirements,
    );
    // [UpcomingExpansion.tsx] also pulses while the tutorial points here.
    const showHelper =
      (canExpand &&
        (game.farmActivity["Tree Chopped"] ?? 0) >= 3 &&
        !!game.inventory["Basic Land"]?.lte(6)) ||
      getTutorialNudge(game) === "expand-land";

    return {
      landscaping: state.matches("landscaping"),
      basicLand,
      islandType: game.island.type,
      construction: game.expansionConstruction,
      hasRequirements: !!requirements,
      showHelper,
      labels: requirements ? labelsOf(game, requirements, coinCost) : null,
    };
  }

  equals = (a: Slice, b: Slice) =>
    a.landscaping === b.landscaping &&
    a.basicLand === b.basicLand &&
    a.islandType === b.islandType &&
    a.construction === b.construction &&
    a.hasRequirements === b.hasRequirements &&
    a.showHelper === b.showHelper &&
    JSON.stringify(a.labels) === JSON.stringify(b.labels);

  /** The layout the current objects were built for [layoutKey]. */
  private builtKey: string | undefined;
  private labelBox: { x: number; y: number; size: number } | undefined;

  async sync(slice: Slice) {
    const token = this.beginSync();
    // [Land.tsx:1302-1334] the DOM unmounts this during landscaping.
    if (slice.landscaping) {
      this.clear();
      return;
    }
    [
      SUNNYSIDE.icons.expand,
      SUNNYSIDE.land.pontoon,
      SUNNYSIDE.land.landComplete,
      SUNNYSIDE.icons.disc,
      SUNNYSIDE.icons.confirm,
      SUNNYSIDE.icons.cancel,
      SUNNYSIDE.icons.lock,
      SUNNYSIDE.ui.emptyBar,
      coinsIcon,
    ].forEach((texture) => queueArt(this.scene, texture));
    LabelChip.queueAssets(this.scene);
    LabelBadge.queueAssets(this.scene);

    // Requirement-chip icons for the current expansion.
    for (const chip of slice.labels?.chips ?? []) {
      queueImage(this.scene, chip.icon);
    }
    await runLoader(this.scene);
    if (this.isStale(token)) return;

    // Only the labels moved on (wood chopped, coins earned): redraw them in
    // place, leaving the icon and its pulse running.
    const key = layoutKey(slice, Date.now());
    if (key === this.builtKey && this.objects.length > 0) {
      this.clearLabels();
      if (this.labelBox && slice.labels) {
        this.createRequirementLabels(this.labelBox, slice.labels);
      }
      return;
    }

    this.clear();
    this.builtKey = key;
    this.revealing = false;

    const origin = EXPANSION_ORIGINS[slice.basicLand];
    if (!origin) return;

    // MapPlacement(origin.x - 3, origin.y + 3, 6, 6) — block top-left.
    const block = gridToWorld({
      x: origin.x - BLOCK_TILES / 2,
      y: origin.y + BLOCK_TILES / 2,
    });
    const blockSize = BLOCK_TILES * WORLD_TILE;

    if (slice.construction) {
      if (slice.construction.readyAt > Date.now()) {
        this.createPontoon(block, slice.construction);
      } else {
        this.createLandComplete(block, slice);
      }
      return;
    }

    const maxExpanded =
      slice.islandType === "basic"
        ? slice.basicLand + 1 > 9
        : slice.islandType === "spring"
          ? slice.basicLand + 1 > 16
          : false;

    if (slice.hasRequirements && !maxExpanded) {
      this.createExpandIcon(block, blockSize, slice);
    }
  }

  /** Goblins building the land: pontoon art + a re-sync when it completes. */
  private createPontoon(
    block: { x: number; y: number },
    { createdAt, readyAt }: { createdAt: number; readyAt: number },
  ) {
    // The pontoon is an animated GIF in the DOM — play its converted strip.
    const pontoon =
      resolveArtObject(this.scene, undefined, SUNNYSIDE.land.pontoon) ??
      this.scene.add.image(0, 0, SUNNYSIDE.land.pontoon);
    pontoon
      .setPosition(block.x - 10, block.y + 20)
      .setOrigin(0, 0)
      .setDepth(DEPTHS.WATER_DECOR);
    nativeScale(pontoon, 129);
    makeClickable(this.scene, pontoon, () =>
      this.bridge.farmModal.open("pontoon"),
    );
    this.objects.push(pontoon);

    // In-scene construction progress [Pontoon.tsx: bar at (45, 82) in the block].
    this.pontoonTiming = { createdAt, readyAt };
    if (this.bridge.ui.get().showTimers) {
      this.pontoonBar = new ProgressBarSprite(this.scene, {
        x: block.x + 45,
        y: block.y + 82,
        formatLength: "medium",
        depth: DEPTHS.WATER_DECOR + 1,
      });
      this.updatePontoonBar();
    }

    // Flip to the reveal state the moment construction finishes.
    // Wall clock, not game time: see core/wallClock.ts.
    this.cancelReadyTimer?.();
    this.cancelReadyTimer = callAtWallTime(this.scene, readyAt + 100, () => {
      // The land arrives in front of the player. A timer that only fires
      // once the game is back from the background is too late to announce.
      if (Date.now() - readyAt < READY_SOUND_WINDOW_MS) {
        playActionSound("ready");
      }
      void this.sync(this.bridge.select((state) => this.selector(state)));
    });
  }

  private updatePontoonBar() {
    if (!this.pontoonBar || !this.pontoonTiming) return;
    const { createdAt, readyAt } = this.pontoonTiming;
    const now = Date.now();
    const total = (readyAt - createdAt) / 1000;
    // [Pontoon.tsx useCountdown] whole seconds, rounded up.
    const secondsLeft = Math.max(Math.ceil((readyAt - now) / 1000), 0);
    this.pontoonBar.set(((total - secondsLeft) / total) * 100, secondsLeft);
  }

  update(_time: number, delta: number) {
    if (!this.pontoonBar) return;
    if (!this.secondElapsed(delta)) return;
    this.updatePontoonBar();
  }

  /** Construction done: completed land art + pulsating reveal marker. */
  private createLandComplete(block: { x: number; y: number }, slice: Slice) {
    const blockBottom = block.y + BLOCK_TILES * WORLD_TILE;

    const land = this.scene.add
      .image(block.x + 18, blockBottom - 12, SUNNYSIDE.land.landComplete)
      .setOrigin(0, 1)
      .setDepth(DEPTHS.WATER_DECOR);
    nativeScale(land, 66);
    // [UpcomingExpansion.tsx] hover:img-highlight.
    makeClickable(this.scene, land, () => this.onReveal(slice), {
      glow: () => land,
    });

    // UI icons composited at chosen sizes (a badge centred on a disc), not
    // world art — they have to honour the size the layout picked.
    const disc = this.scene.add
      .image(block.x + 42, blockBottom - 36, SUNNYSIDE.icons.disc)
      .setOrigin(0, 1)
      .setDepth(DEPTHS.WATER_DECOR);
    fitWidth(disc, 20);

    const confirm = this.scene.add
      .image(block.x + 42 + 4, blockBottom - 36 - 5, SUNNYSIDE.icons.confirm)
      .setOrigin(0, 1)
      .setDepth(DEPTHS.WATER_DECOR);
    fitWidth(confirm, 12);

    // [UpcomingExpansion.tsx:218] animate-pulsate.
    this.tweens.push(pulsate(this.scene, disc), pulsate(this.scene, confirm));

    this.objects.push(land, disc, confirm);
  }

  /** UpcomingExpansion's onReveal, verbatim behaviour. */
  private onReveal(slice: Slice) {
    // The DOM unmounts ExpansionBuilding in the same render as the send; the
    // selector here re-derives on an interval, so take the marker down now —
    // a second tap would send land.revealed again (and throw).
    if (this.revealing) return;
    this.revealing = true;
    // The next sync rebuilds rather than redrawing labels in place.
    this.builtKey = undefined;
    this.tweens.forEach((tween) => tween.remove());
    this.tweens = [];
    this.objects.forEach((object) =>
      (object as Phaser.GameObjects.Image)
        .disableInteractive()
        .setVisible(false),
    );
    this.bridge.dispatch({ type: "land.revealed" });
    this.bridge.dispatch({ type: "SAVE" });
    playActionSound("expand_land");

    if (this.bridge.ui.get().showAnimations) confetti();

    const expansions = slice.basicLand + 1;
    if (expansions === 4) this.bridge.openModal("BETTY");
    if (expansions === 5) this.bridge.openModal("FIREPIT_RHUBARB");
  }

  private createExpandIcon(
    block: { x: number; y: number },
    blockSize: number,
    { showHelper, labels }: Slice,
  ) {
    // DOM centres icon + labels as a flex column; labels are game-layer
    // content, so they render here in Phaser too.
    const icon = this.scene.add
      .image(
        block.x + blockSize / 2,
        block.y + blockSize / 2 - 6,
        SUNNYSIDE.icons.expand,
      )
      .setOrigin(0.5, 0.5)
      .setDepth(DEPTHS.WATER_DECOR);
    // 18px is what the label rows below are positioned against.
    fitWidth(icon, 18);
    // [ExpandIcon] hover:img-highlight.
    makeClickable(
      this.scene,
      icon,
      () => this.bridge.farmModal.open("expansionRequirements"),
      { glow: () => icon },
    );

    // [UpcomingExpansion.tsx:85] animate-pulsate while the helper shows.
    if (showHelper) this.tweens.push(pulsate(this.scene, icon));

    this.objects.push(icon);
    this.labelBox = { x: block.x, y: block.y, size: blockSize };
    if (labels) this.createRequirementLabels(this.labelBox, labels);
  }

  /**
   * [UpcomingExpansion.tsx ExpandIcon] requirement labels under the icon —
   * game-layer content, rendered as Phaser label chips.
   */
  private createRequirementLabels(
    box: { x: number; y: number; size: number },
    labels: LabelsSpec,
  ) {
    const centreX = box.x + box.size / 2;
    let rowY = box.y + box.size / 2 + 6;
    const depth = DEPTHS.WATER_DECOR + 1;

    if (labels.chips) {
      // [ExpandIcon] each requirement is a RequirementLabel (red `danger`
      // when short, box-less `transparent` when met) followed by a confirm
      // tick (h-4, ml-0.5) once met, in an `mr-3` wrapping row.
      const TICK_HEIGHT = 16 / PIXEL_SCALE;
      const TICK_GAP = 2 / PIXEL_SCALE;
      const ROW_GAP = 12 / PIXEL_SCALE;
      const tickWidth = (() => {
        if (!this.scene.textures.exists(SUNNYSIDE.icons.confirm)) return 0;
        const frame = this.scene.textures.get(SUNNYSIDE.icons.confirm).get();
        return (frame.width / frame.height) * TICK_HEIGHT;
      })();
      const requirements = labels.chips.map((spec) => ({
        met: spec.met,
        chip: new LabelChip(this.scene, {
          x: 0,
          y: 0,
          icon: spec.icon,
          iconWidth: 6,
          text: spec.text,
          type: spec.met ? "transparent" : "danger",
          textColor: spec.textColor,
          depth,
        }),
      }));
      const spanOf = ({ chip, met }: (typeof requirements)[number]) =>
        chip.width + (met && tickWidth ? TICK_GAP + tickWidth : 0);
      const total =
        requirements.reduce((sum, item) => sum + spanOf(item), 0) +
        ROW_GAP * (requirements.length - 1);
      let x = centreX - total / 2;
      for (const item of requirements) {
        item.chip.setPosition(x, rowY);
        this.chips.push(item.chip);
        if (item.met && tickWidth) {
          const tick = this.scene.add
            .image(
              x + item.chip.width + TICK_GAP,
              rowY + 4,
              SUNNYSIDE.icons.confirm,
            )
            .setOrigin(0, 0.5)
            .setDepth(depth);
          tick.setDisplaySize(tickWidth, TICK_HEIGHT);
          // With the chips: a labels-only redraw replaces both.
          this.chips.push(tick);
        }
        x += spanOf(item) + ROW_GAP;
      }
      rowY += 10;
    }

    // The DOM's real `Label`s (expand / level lock): the box is centred and
    // its 9px icon hangs off the left edge [Label.tsx].
    if (labels.badge) {
      const badge = new LabelBadge(this.scene, {
        x: 0,
        y: rowY,
        text: labels.badge.text,
        icon: labels.badge.icon,
        depth,
      });
      badge.setPosition(Math.round(centreX - badge.width / 2), rowY);
      this.chips.push(badge);
    }
  }

  private clearLabels() {
    this.chips.forEach((chip) => chip.destroy());
    this.chips = [];
  }

  private clear() {
    this.builtKey = undefined;
    this.labelBox = undefined;
    this.clearLabels();
    this.pontoonBar?.destroy();
    this.pontoonBar = undefined;
    this.pontoonTiming = undefined;
    this.cancelReadyTimer?.();
    this.cancelReadyTimer = undefined;
    this.tweens.forEach((tween) => tween.remove());
    this.tweens = [];
    this.objects.forEach((object) => object.destroy());
    this.objects = [];
  }

  protected onDestroy() {
    this.clear();
  }
}
