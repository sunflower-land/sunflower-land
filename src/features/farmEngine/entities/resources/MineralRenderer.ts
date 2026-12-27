import { CHIPS, type ChipMaterial } from "../../core/juice";
import { callAtWallTime } from "../../core/wallClock";
import Decimal from "decimal.js-light";
import { SUNNYSIDE } from "assets/sunnyside";
import ironOre from "assets/resources/iron_ore.png";
import goldOre from "assets/resources/gold_ore.png";
import crimstone1 from "assets/resources/crimstone/crimstone_rock_1.webp";
import crimstone2 from "assets/resources/crimstone/crimstone_rock_2.webp";
import crimstone3 from "assets/resources/crimstone/crimstone_rock_3.webp";
import crimstone4 from "assets/resources/crimstone/crimstone_rock_4.webp";
import crimstone5 from "assets/resources/crimstone/crimstone_rock_5.webp";
import crimstone6 from "assets/resources/crimstone/crimstone_rock_6.webp";
import crimstoneSpark from "assets/resources/crimstone/crimstone_rock_spark.png";
import crimstoneOneDrop from "assets/resources/crimstone/crimstone_rock_one_drop.png";
import crimstoneThreeDrop from "assets/resources/crimstone/crimstone_rock_three_drop.png";
import sunstone1 from "assets/resources/sunstone/sunstone_rock_1.webp";
import sunstone2 from "assets/resources/sunstone/sunstone_rock_2.webp";
import sunstone3 from "assets/resources/sunstone/sunstone_rock_3.webp";
import sunstone4 from "assets/resources/sunstone/sunstone_rock_4.webp";
import sunstone5 from "assets/resources/sunstone/sunstone_rock_5.webp";
import sunstone6 from "assets/resources/sunstone/sunstone_rock_6.webp";
import sunstone7 from "assets/resources/sunstone/sunstone_rock_7.webp";
import sunstone8 from "assets/resources/sunstone/sunstone_rock_8.webp";
import sunstone9 from "assets/resources/sunstone/sunstone_rock_9.webp";
import sunstone10 from "assets/resources/sunstone/sunstone_rock_10.webp";
import sunstoneSpark from "assets/resources/sunstone/sunstone_rock_spark.png";
import sunstoneDrop from "assets/resources/sunstone/sunstone_drop.png";

import type {
  GameState,
  InventoryItemName,
  Rock,
} from "features/game/types/game";
import { ITEM_DETAILS } from "features/game/types/images";
import type { RockName } from "features/game/types/resources";
import { canMine, getMineReadyAt } from "features/game/lib/resourceNodes";
import { isCollectibleBuilt } from "features/game/lib/collectibleBuilt";
import { isWearableActive } from "features/game/lib/wearables";
import { getCrimstoneDropAmount } from "features/game/events/landExpansion/mineCrimstone";
import { getCrimstoneStage } from "features/game/expansion/components/resources/crimstone/getCrimstoneStage";
import { getCrimstoneResetAt } from "features/game/lib/resourceNodes";
import { getSunstoneStage } from "features/game/expansion/components/resources/sunstone/getSunstoneStage";
import type { GameBridge } from "../../bridge/GameBridge";
import type { ResourceHoverKind } from "../../bridge/GameBridge";
import { queueImage } from "../../core/assets";
import { playSound } from "../../core/sounds";
import { playActionSound } from "lib/utils/actionSounds";
import { playYieldFloat } from "../../components/YieldFloat";
import type { FarmScene } from "../../scenes/FarmScene";
import {
  RESTAMP_HOLD_MS,
  ResourceNodeRenderer,
  type NodeObjects,
  type NodeSlice,
  type RenderContext,
} from "./ResourceNodeRenderer";
import { playDropSheet, queueSheet, type ArtSpec, type SheetSpec } from "./lib";

/**
 * Config-driven renderer for every mineable rock family [Stone.tsx, Iron.tsx,
 * Gold.tsx, Crimstone.tsx, Sunstone.tsx and their components]. The DOM
 * components are structurally identical; the differences live in the config
 * tables below (art, sheets, tools, events, stages).
 */

type MineralNode = Rock & { name?: string; minesLeft?: number };

export type MineralConfig = {
  key: string;
  hoverKind: ResourceHoverKind;
  dims: { width: number; height: number };
  selectNodes: (game: GameState) => Record<string, MineralNode>;
  staticArt: (node: MineralNode, game: GameState, now: number) => ArtSpec;
  strikeSheet: (node: MineralNode) => SheetSpec;
  dropSheet: (node: MineralNode, game: GameState, now: number) => SheetSpec;
  yieldFx: (node: MineralNode) => { icon: string; iconWidth: number };
  allAssets: (slice: NodeSlice<MineralNode>) => string[];
  allSheets: (slice: NodeSlice<MineralNode>) => SheetSpec[];
  /** The rock's name, for the windowed ready time [getMineReadyAt]. */
  rockName: (node: MineralNode) => RockName;
  /**
   * When a RECOVERED node's art next changes on its own (crimstone's reset
   * to stage 1) — the renderer re-syncs just after it.
   */
  nextArtChangeAt?: (node: MineralNode, game: GameState) => number;
  /**
   * [Gold.tsx / Crimstone.tsx isRecentlyMined] a minedAt change holds the
   * depleted view for RESTAMP_HOLD_MS, then flashes lightning when ready.
   * Stone, iron and sunstone have neither.
   */
  restampHold?: boolean;
  /**
   * The strike sheet is a spark over the rock (crimstone, sunstone) rather
   * than a replacement for it (stone, iron, gold) [Recovered*.tsx].
   */
  strikeKeepsArt?: boolean;
  isDepleted: (node: MineralNode, game: GameState, now: number) => boolean;
  hasTool: (game: GameState, node: MineralNode) => boolean;
  /** Item to auto-select on strike (undefined = skip, per Quarry rule). */
  toolToSelect: (game: GameState) => InventoryItemName | undefined;
  instaMine: (game: GameState) => boolean;
  collect: (
    bridge: GameBridge,
    id: string,
    node: MineralNode,
    game: GameState,
  ) => number; // dispatches the event, returns the drop amount for the float
};

export class MineralRenderer extends ResourceNodeRenderer<MineralNode> {
  protected readonly rowKind = "minerals" as const;
  /** Chip colours for strike feedback, by mineral. */
  private chipMaterial(): ChipMaterial {
    return this.config.key in CHIPS
      ? (this.config.key as ChipMaterial)
      : "stone";
  }

  protected readonly rendererKey: string;
  protected readonly tileDims: { width: number; height: number };
  protected readonly hoverKind: ResourceHoverKind;

  constructor(
    scene: FarmScene,
    bridge: GameBridge,
    private readonly config: MineralConfig,
  ) {
    super(scene, bridge);
    this.rendererKey = config.key;
    this.tileDims = config.dims;
    this.hoverKind = config.hoverKind;
  }

  private recoveryTimers = new Map<string, () => void>();

  protected selectNodes(game: GameState) {
    return this.config.selectNodes(game);
  }

  protected collectAssets(slice: NodeSlice<MineralNode>) {
    this.config.allAssets(slice).forEach((url) => queueImage(this.scene, url));
    this.config
      .allSheets(slice)
      .forEach((spec) => queueSheet(this.scene, spec));
    queueImage(this.scene, SUNNYSIDE.ui.emptyBar);
    Object.values(slice.nodes).forEach((node) =>
      queueImage(this.scene, this.config.yieldFx(node).icon),
    );
  }

  protected renderNode(
    id: string,
    node: MineralNode,
    objects: NodeObjects,
    ctx: RenderContext,
  ) {
    // [Gold.tsx / Crimstone.tsx] a minedAt change holds the depleted view
    // for RESTAMP_HOLD_MS, then flashes lightning once recovered. Skipped
    // when the rock stays depleted past the hold anyway (an ordinary mine).
    const prevNode = this.prevNodes[id];
    if (
      this.config.restampHold &&
      prevNode &&
      prevNode.stone.minedAt !== node.stone.minedAt &&
      getMineReadyAt(node, this.config.rockName(node), this.game()) <=
        Date.now() + RESTAMP_HOLD_MS
    ) {
      this.holdThenFlash(id, () => {
        const fresh = this.config.selectNodes(this.game())[id];
        return (
          !!fresh && !this.config.isDepleted(fresh, this.game(), Date.now())
        );
      });
    }
    this.recoveryTimers.get(id)?.();
    this.recoveryTimers.delete(id);

    const game = this.game();
    const now = Date.now();
    const recovering = this.config.isDepleted(node, game, now);
    const depleted = recovering || this.isRecentlyRestamped(id);
    const art = this.config.staticArt(node, game, now);

    if (depleted) {
      objects.strike?.destroy();
      objects.strike = undefined;
      objects.bar?.destroy();
      objects.bar = undefined;
      this.setArt(objects, ctx, { ...art, alpha: 0.5 });

      // Windowed, like isDepleted; a rock with no marker reads as its raw
      // recovery time [getMineReadyAt].
      const readyAt = getMineReadyAt(node, this.config.rockName(node), game);
      // The hold re-renders itself when it ends.
      if (!recovering) return;
      // Wall clock, not game time: see core/wallClock.ts.
      this.recoveryTimers.set(
        id,
        callAtWallTime(
          this.scene,
          readyAt + 100,
          () =>
            void this.sync(this.bridge.select((state) => this.selector(state))),
        ),
      );
      return;
    }

    // Recovered: the static art; while struck, the strike sheet replaces it
    // [RecoveredStone.tsx renders the image only when touchCount is 0] or
    // sparks over it [RecoveredCrimstone.tsx].
    this.setArt(objects, ctx, art);
    if (objects.touch > 0) {
      if (!this.config.strikeKeepsArt) objects.art?.setVisible(false);
      this.playStrike(
        id,
        objects,
        ctx.box,
        this.config.strikeSheet(node),
        ctx.depth + 1,
      );
      this.showHealthBar(objects, ctx.box);
    } else {
      objects.strike?.destroy();
      objects.strike = undefined;
    }

    // [Crimstone.tsx resetClock] art that changes with no state change (the
    // reset to stage 1) needs its own wake-up once the rock has recovered.
    const artChangeAt = this.config.nextArtChangeAt?.(node, game);
    if (artChangeAt !== undefined && now <= artChangeAt) {
      this.recoveryTimers.set(
        id,
        callAtWallTime(
          this.scene,
          artChangeAt + 100,
          () =>
            void this.sync(this.bridge.select((state) => this.selector(state))),
        ),
      );
    }
  }

  protected affordance(id: string) {
    const game = this.game();
    const node = this.config.selectNodes(game)[id];
    if (!node) return "default" as const;
    if (
      this.config.isDepleted(node, game, Date.now()) ||
      this.isRecentlyRestamped(id)
    ) {
      return "default" as const;
    }
    return this.config.hasTool(game, node)
      ? ("pointer" as const)
      : ("not-allowed" as const);
  }

  protected onNodeClick(id: string) {
    const machine = this.bridge.select((state) => state);
    const game = machine.context.state;
    const node = this.config.selectNodes(game)[id];
    if (!node) return;

    const now = Date.now();
    // Depleted (or held after a re-stamp), or no pickaxe: show the timer /
    // "Craft pickaxe" popover.
    const resting =
      this.config.isDepleted(node, game, now) || this.isRecentlyRestamped(id);
    if (resting || !this.config.hasTool(game, node)) {
      if (!resting) playActionSound("refuse");
      this.showIdleClickPopover(id);
      return;
    }

    const tool = this.config.toolToSelect(game);
    if (tool) this.bridge.selectItem(tool);

    this.impact(id, this.chipMaterial());

    if (this.config.instaMine(game)) {
      this.mine(id);
      return;
    }

    const fire = this.bumpTouch(id);
    // Only the struck node changes: redraw it alone.
    this.rerender(id);
    // [RecoveredStone.tsx] 'mining' plays from an effect on touchCount > 0;
    // the collecting strike (and Tap Prospector) batch the count back to 0,
    // so only mining_fall is heard.
    if (!fire) {
      playSound("mining");
      return;
    }
    this.mine(id);
  }

  private mine(id: string) {
    const game = this.game();
    const node = this.config.selectNodes(game)[id];
    if (!node) return;

    const amount = this.config.collect(this.bridge, id, node, game);
    playSound("mining_fall");
    this.impact(id, this.chipMaterial(), "break");

    // The drop sheet is picked off the POST-hit rock, like the DOM's
    // depleting view which renders after the event [DepletingCrimstone.tsx].
    // A rock the hit deleted (a sunstone's last mine) unmounts with its
    // Depleting view in the DOM, so nothing plays.
    const minedGame = this.game();
    const minedNode = this.config.selectNodes(minedGame)[id];
    if (this.bridge.ui.get().showAnimations && minedNode) {
      const box = this.boxOf(id) ?? this.boxFor(node);
      playDropSheet(
        this.scene,
        box,
        this.config.dropSheet(minedNode, minedGame, Date.now()),
        box.y + 100_000, // well above the entity band, like the DOM z-40
      );
      // [DepletingStone.tsx] hidden when 0; the raw amount, centred in a
      // 48px strip at left -16, top -12.
      if (amount) {
        const fx = this.config.yieldFx(node);
        playYieldFloat(this.scene, {
          x: box.x - 16 + 24,
          y: box.y - 12,
          amount,
          icon: fx.icon,
          iconWidth: fx.iconWidth,
          depth: box.y + 100_000,
          align: "center",
          raw: true,
        });
      }
    }

    this.resetTouch(id);
  }

  protected onNodeRemoved(id: string) {
    this.recoveryTimers.get(id)?.();
    this.recoveryTimers.delete(id);
  }

  protected onDestroy() {
    this.recoveryTimers.forEach((cancel) => cancel());
    this.recoveryTimers.clear();
    super.onDestroy();
  }
}

/* ------------------------------------------------------------------ */
/* Family configs                                                      */
/* ------------------------------------------------------------------ */

/**
 * The forged rocks' art is 18px wide, more than their 16px tile; the DOM drew
 * it at 15, and at native size neighbouring rocks ran into each other
 * (player report), so they `fit`.
 */
const BASE_ROCK_ART: Record<string, Omit<ArtSpec, "texture">> = {
  "Stone Rock": { width: 14, top: 3, left: 1 },
  "Fused Stone Rock": { width: 15, top: 1, left: 0.238, fit: true },
  "Reinforced Stone Rock": {
    width: 15,
    top: -0.523,
    left: 0.62,
    fit: true,
  },
  "Iron Rock": { width: 14, top: 3, left: 1 },
  "Refined Iron Rock": { width: 15, top: 3, left: 1, fit: true },
  "Tempered Iron Rock": { width: 15, top: 1, left: 1, fit: true },
  "Gold Rock": { width: 14, top: 3, left: 1 },
  "Pure Gold Rock": { width: 15, top: 3, left: 1, fit: true },
  "Prime Gold Rock": { width: 15, top: 1, left: 1, fit: true },
};

const rockItemArt = (name: string): ArtSpec => ({
  texture: ITEM_DETAILS[name as InventoryItemName].image,
  ...BASE_ROCK_ART[name],
});

const BIG_DROP = {
  frameWidth: 112,
  frameHeight: 48,
  fps: 20,
  steps: 10,
  bottom: -13,
  right: -63,
};
const BIG_STRIKE = {
  frameWidth: 112,
  frameHeight: 48,
  fps: 24,
  steps: 6,
  bottom: -13,
  right: -63,
};
const TIER_STRIKE = {
  frameWidth: 48,
  frameHeight: 27,
  fps: 24,
  steps: 6,
  bottom: 0.333,
  right: -16.14,
};

const nodeName = (node: MineralNode, fallback: string) => node.name ?? fallback;

export const STONE_CONFIG: MineralConfig = {
  key: "stone",
  hoverKind: "stone",
  dims: { width: 1, height: 1 },
  selectNodes: (game) => game.stones as Record<string, MineralNode>,
  staticArt: (node) => rockItemArt(nodeName(node, "Stone Rock")),
  strikeSheet: (node) => {
    const name = nodeName(node, "Stone Rock");
    const sheet = (
      SUNNYSIDE.resource.rocks.strikeSheet as Record<string, string>
    )[name];
    return name === "Stone Rock"
      ? { url: sheet, ...BIG_STRIKE }
      : { url: sheet, ...TIER_STRIKE };
  },
  dropSheet: () => ({ url: SUNNYSIDE.resource.stoneDropSheet, ...BIG_DROP }),
  yieldFx: () => ({ icon: SUNNYSIDE.resource.stone, iconWidth: 10 }),
  allAssets: (slice) =>
    Object.values(slice.nodes).map(
      (node) => rockItemArt(nodeName(node, "Stone Rock")).texture,
    ),
  allSheets: (slice) => [
    ...Object.values(slice.nodes).map((node) => STONE_CONFIG.strikeSheet(node)),
    { url: SUNNYSIDE.resource.stoneDropSheet, ...BIG_DROP },
  ],
  rockName: (node) => nodeName(node, "Stone Rock") as RockName,
  isDepleted: (node, game, now) =>
    !canMine(node, nodeName(node, "Stone Rock") as never, game, now),
  hasTool: (game, node) => {
    const required = isCollectibleBuilt({ name: "Quarry", game })
      ? new Decimal(0)
      : new Decimal(1).mul(node.multiplier ?? 1);
    return (
      required.lte(0) ||
      (game.inventory.Pickaxe ?? new Decimal(0)).gte(required)
    );
  },
  toolToSelect: (game) =>
    isCollectibleBuilt({ name: "Quarry", game }) ? undefined : "Pickaxe",
  instaMine: (game) => !!game.bumpkin?.skills["Tap Prospector"],
  // [Stone.tsx] the float reads what the reducer actually added: same
  // timestamp, boosts and rolls as the mined event.
  collect: (bridge, id, _node, game) => {
    const before = game.inventory.Stone ?? new Decimal(0);
    const newState = bridge.dispatch({ type: "stoneRock.mined", index: id });
    return (newState.context.state.inventory.Stone ?? new Decimal(0))
      .minus(before)
      .toNumber();
  },
};

export const IRON_CONFIG: MineralConfig = {
  ...STONE_CONFIG,
  key: "iron",
  hoverKind: "iron",
  selectNodes: (game) => game.iron as Record<string, MineralNode>,
  staticArt: (node) => rockItemArt(nodeName(node, "Iron Rock")),
  strikeSheet: () => ({
    url: SUNNYSIDE.resource.ironStrikeSheet,
    ...BIG_STRIKE,
  }),
  dropSheet: () => ({ url: SUNNYSIDE.resource.ironDropSheet, ...BIG_DROP }),
  yieldFx: () => ({ icon: ironOre, iconWidth: 10 }),
  allAssets: (slice) =>
    Object.values(slice.nodes).map(
      (node) => rockItemArt(nodeName(node, "Iron Rock")).texture,
    ),
  allSheets: () => [
    { url: SUNNYSIDE.resource.ironStrikeSheet, ...BIG_STRIKE },
    { url: SUNNYSIDE.resource.ironDropSheet, ...BIG_DROP },
  ],
  rockName: (node) => nodeName(node, "Iron Rock") as RockName,
  isDepleted: (node, game, now) =>
    !canMine(node, nodeName(node, "Iron Rock") as never, game, now),
  hasTool: (game, node) =>
    (node.multiplier ?? 1) <= 0 ||
    (game.inventory["Stone Pickaxe"] ?? new Decimal(0)).gte(
      node.multiplier ?? 1,
    ),
  toolToSelect: () => "Stone Pickaxe",
  // [Iron.tsx] the float reads what the reducer actually added: same
  // timestamp, boosts and rolls as the mined event.
  collect: (bridge, id, _node, game) => {
    const before = game.inventory.Iron ?? new Decimal(0);
    const newState = bridge.dispatch({ type: "ironRock.mined", index: id });
    return (newState.context.state.inventory.Iron ?? new Decimal(0))
      .minus(before)
      .toNumber();
  },
};

export const GOLD_CONFIG: MineralConfig = {
  ...IRON_CONFIG,
  key: "gold",
  restampHold: true,
  hoverKind: "gold",
  selectNodes: (game) => game.gold as Record<string, MineralNode>,
  staticArt: (node) => rockItemArt(nodeName(node, "Gold Rock")),
  strikeSheet: () => ({
    url: SUNNYSIDE.resource.goldStrikeSheet,
    ...BIG_STRIKE,
  }),
  dropSheet: () => ({ url: SUNNYSIDE.resource.goldDropSheet, ...BIG_DROP }),
  yieldFx: () => ({ icon: goldOre, iconWidth: 10 }),
  allAssets: (slice) =>
    Object.values(slice.nodes).map(
      (node) => rockItemArt(nodeName(node, "Gold Rock")).texture,
    ),
  allSheets: () => [
    { url: SUNNYSIDE.resource.goldStrikeSheet, ...BIG_STRIKE },
    { url: SUNNYSIDE.resource.goldDropSheet, ...BIG_DROP },
  ],
  rockName: (node) => nodeName(node, "Gold Rock") as RockName,
  isDepleted: (node, game, now) =>
    !canMine(node, nodeName(node, "Gold Rock") as never, game, now),
  hasTool: (game, node) =>
    (node.multiplier ?? 1) <= 0 ||
    (game.inventory["Iron Pickaxe"] ?? new Decimal(0)).gte(
      node.multiplier ?? 1,
    ),
  toolToSelect: () => "Iron Pickaxe",
  // [Gold.tsx] the float reads what the reducer actually added: same
  // timestamp, boosts and rolls as the mined event.
  collect: (bridge, id, _node, game) => {
    const before = game.inventory.Gold ?? new Decimal(0);
    const newState = bridge.dispatch({ type: "goldRock.mined", index: id });
    return (newState.context.state.inventory.Gold ?? new Decimal(0))
      .minus(before)
      .toNumber();
  },
};

const CRIMSTONE_STAGES = [
  crimstone1,
  crimstone2,
  crimstone3,
  crimstone4,
  crimstone5,
  crimstone6,
];
const SUNSTONE_STAGES = [
  sunstone1,
  sunstone2,
  sunstone3,
  sunstone4,
  sunstone5,
  sunstone6,
  sunstone7,
  sunstone8,
  sunstone9,
  sunstone10,
];

const crimstoneReadyAt = (node: MineralNode, game: GameState) =>
  getMineReadyAt(node as never, "Crimstone Rock", game);

/** [Crimstone.tsx] reset counts from the windowed ready time. */
const crimstoneResetAt = (node: MineralNode, game: GameState) =>
  getCrimstoneResetAt({
    minedAt: node.stone.minedAt,
    readyAt: crimstoneReadyAt(node, game),
  });

export const CRIMSTONE_CONFIG: MineralConfig = {
  key: "crimstone",
  restampHold: true,
  strikeKeepsArt: true,
  hoverKind: "crimstone",
  dims: { width: 2, height: 2 },
  selectNodes: (game) => game.crimstones as Record<string, MineralNode>,
  staticArt: (node, game, now) => {
    const stage = getCrimstoneStage(
      node.minesLeft ?? 5,
      now,
      crimstoneReadyAt(node, game),
      crimstoneResetAt(node, game),
    );
    return {
      texture: CRIMSTONE_STAGES[stage - 1],
      width: 24,
      bottom: 1,
      right: 4,
    };
  },
  strikeSheet: () => ({
    url: crimstoneSpark,
    frameWidth: 48,
    frameHeight: 48,
    fps: 24,
    steps: 6,
    bottom: 0,
    left: -4,
  }),
  dropSheet: (node, game, now) => ({
    url:
      getCrimstoneStage(
        node.minesLeft ?? 5,
        now,
        crimstoneReadyAt(node, game),
        crimstoneResetAt(node, game),
      ) === 6
        ? crimstoneThreeDrop
        : crimstoneOneDrop,
    frameWidth: 96,
    frameHeight: 48,
    fps: 20,
    steps: 10,
    bottom: -13,
    right: -63,
  }),
  yieldFx: () => ({ icon: ITEM_DETAILS.Crimstone.image, iconWidth: 9 }),
  allAssets: () => CRIMSTONE_STAGES,
  allSheets: () => [
    CRIMSTONE_CONFIG.strikeSheet({} as MineralNode),
    {
      url: crimstoneOneDrop,
      frameWidth: 96,
      frameHeight: 48,
      fps: 20,
      steps: 10,
    },
    {
      url: crimstoneThreeDrop,
      frameWidth: 96,
      frameHeight: 48,
      fps: 20,
      steps: 10,
    },
  ],
  rockName: () => "Crimstone Rock",
  nextArtChangeAt: (node, game) => crimstoneResetAt(node, game),
  isDepleted: (node, game, now) => !canMine(node, "Crimstone Rock", game, now),
  hasTool: (game) =>
    isWearableActive({ name: "Crimstone Spikes Hair", game }) ||
    (game.inventory["Gold Pickaxe"] ?? new Decimal(0)).gte(1),
  toolToSelect: (game) =>
    isWearableActive({ name: "Crimstone Spikes Hair", game })
      ? undefined
      : "Gold Pickaxe",
  instaMine: () => false,
  collect: (bridge, id, node, game) => {
    const now = Date.now();
    const stage = getCrimstoneStage(
      node.minesLeft ?? 5,
      now,
      crimstoneReadyAt(node, game),
      crimstoneResetAt(node, game),
    );
    const amount = getCrimstoneDropAmount({
      game,
      rock: {
        ...node,
        minesLeft: stage === 1 ? 5 : (node.minesLeft ?? 5),
      } as never,
    }).amount.toNumber();
    bridge.dispatch({ type: "crimstoneRock.mined", index: id });
    return Number(amount);
  },
};

export const SUNSTONE_CONFIG: MineralConfig = {
  key: "sunstone",
  strikeKeepsArt: true,
  hoverKind: "sunstone",
  dims: { width: 2, height: 2 },
  selectNodes: (game) => game.sunstones as Record<string, MineralNode>,
  staticArt: (node) => ({
    texture: SUNSTONE_STAGES[getSunstoneStage(node.minesLeft ?? 10) - 1],
    width: 24,
    bottom: 1,
    right: 4,
  }),
  strikeSheet: () => ({
    url: sunstoneSpark,
    frameWidth: 48,
    frameHeight: 48,
    fps: 24,
    steps: 6,
    bottom: 0,
    right: -4,
  }),
  dropSheet: () => ({
    url: sunstoneDrop,
    frameWidth: 96,
    frameHeight: 48,
    fps: 20,
    steps: 10,
    bottom: -13,
    right: -63,
  }),
  yieldFx: () => ({ icon: ITEM_DETAILS.Sunstone.image, iconWidth: 13 }),
  allAssets: () => SUNSTONE_STAGES,
  allSheets: () => [
    SUNSTONE_CONFIG.strikeSheet({} as MineralNode),
    SUNSTONE_CONFIG.dropSheet({} as MineralNode, {} as GameState, 0),
  ],
  rockName: () => "Sunstone Rock",
  // Sunstone deliberately uses now <= readyAt, not canMine (Sunstone.tsx).
  isDepleted: (node, game, now) =>
    now <= getMineReadyAt(node as never, "Sunstone Rock", game),
  hasTool: (game) => (game.inventory["Gold Pickaxe"] ?? new Decimal(0)).gte(1),
  toolToSelect: () => "Gold Pickaxe",
  instaMine: () => false,
  collect: (bridge, id) => {
    bridge.dispatch({ type: "sunstoneRock.mined", index: id });
    return 1; // Sunstone.tsx hard-codes the float amount
  },
};
