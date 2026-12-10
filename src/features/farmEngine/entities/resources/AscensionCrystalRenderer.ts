import Decimal from "decimal.js-light";
import crystalArt from "assets/resources/ascension_crystal/ascension_crystal.webp";
import crystalDrop from "assets/resources/ascension_crystal/crystal_rock_drop.png";
import sunstoneSpark from "assets/resources/sunstone/sunstone_rock_spark.png";
import { SUNNYSIDE } from "assets/sunnyside";
import type { GameState } from "features/game/types/game";
import { ITEM_DETAILS } from "features/game/types/images";
import { ASCENSION_SHARDS_PER_MINE } from "features/game/events/landExpansion/mineAscensionCrystal";
import { queueImage } from "../../core/assets";
import { playSound } from "../../core/sounds";
import { playYieldFloat } from "../../components/YieldFloat";
import {
  ResourceNodeRenderer,
  type NodeObjects,
  type NodeSlice,
  type RenderContext,
} from "./ResourceNodeRenderer";
import { playDropSheet, queueSheet, type NodeBox, type SheetSpec } from "./lib";

/**
 * Ascension crystals [AscensionCrystal.tsx + useMinedCrystalGhosts.ts].
 * Single-use: mining deletes the record, so the node's removal IS the
 * depleted state — the removal hook plays the 3-second drop "ghost" at the
 * old position, with the +3 shard float.
 */

type CrystalNode = GameState["ascensionCrystals"][string];

const SPARK: SheetSpec = {
  url: sunstoneSpark,
  frameWidth: 48,
  frameHeight: 48,
  fps: 24,
  steps: 6,
  bottom: 0,
  right: -4,
};

const DROP: SheetSpec = {
  url: crystalDrop,
  frameWidth: 48,
  frameHeight: 48,
  fps: 20,
  steps: 10,
  bottom: -2,
  right: -8,
};

export class AscensionCrystalRenderer extends ResourceNodeRenderer<CrystalNode> {
  protected readonly rowKind = "ascensionCrystals" as const;
  protected readonly rendererKey = "ascensionCrystal";
  protected readonly tileDims = { width: 2, height: 2 };
  protected readonly hoverKind = "ascensionCrystal" as const;
  protected readonly rehoverAfterAct = true;

  /** Crystals this renderer just dispatched a mine for [onNodeRemoved]. */
  private minedIds = new Set<string>();

  protected selectNodes(game: GameState) {
    return game.ascensionCrystals;
  }

  protected collectAssets(_slice: NodeSlice<CrystalNode>) {
    queueImage(this.scene, crystalArt);
    queueSheet(this.scene, SPARK);
    queueSheet(this.scene, DROP);
    queueImage(this.scene, SUNNYSIDE.ui.emptyBar);
    queueImage(this.scene, ITEM_DETAILS["Ascension Shard"].image); // yield float
  }

  protected renderNode(
    id: string,
    _node: CrystalNode,
    objects: NodeObjects,
    ctx: RenderContext,
  ) {
    this.setArt(objects, ctx, {
      texture: crystalArt,
      width: 27,
      bottom: 1,
      right: 2,
    });
    if (objects.touch > 0) {
      this.playStrike(id, objects, ctx.box, SPARK, ctx.depth + 1);
      this.showHealthBar(objects, ctx.box);
    } else {
      objects.strike?.destroy();
      objects.strike = undefined;
    }
  }

  /** Mining ghost: play the drop sheet + shard float at the old position. */
  protected onNodeRemoved(
    id: string,
    _node: CrystalNode | undefined,
    box: NodeBox | undefined,
    deleted: boolean,
  ) {
    // [useMinedCrystalGhosts.ts] only a crystal this player just mined
    // leaves a ghost; one lifted in landscaping, or dropped by a saved
    // layout, just goes.
    const mined = this.minedIds.delete(id);
    if (!box || !deleted || !mined) return;
    if (!this.bridge.ui.get().showAnimations) return;
    // [DepletingAscensionCrystal.tsx] a 500ms sheet, a 1000ms hold, then a
    // 200ms fade; the +3 shares that lifetime, centred in a 48px strip at
    // left -8, top -2.
    playDropSheet(this.scene, box, DROP, box.y + 100_000, 1000);
    playYieldFloat(this.scene, {
      x: box.x - 8 + 24,
      y: box.y - 2,
      amount: ASCENSION_SHARDS_PER_MINE,
      icon: ITEM_DETAILS["Ascension Shard"].image,
      iconWidth: 10,
      depth: box.y + 100_000,
      durationMs: 1700,
      align: "center",
      raw: true,
    });
  }

  /** [RecoveredAscensionCrystal.tsx] cursor-not-allowed with no pickaxe. */
  protected affordance(_id: string) {
    return (this.game().inventory["Gold Pickaxe"] ?? new Decimal(0)).gte(1)
      ? ("pointer" as const)
      : ("not-allowed" as const);
  }

  protected onNodeClick(id: string) {
    const game = this.game();
    const node = game.ascensionCrystals[id];
    if (!node) return;
    if (!(game.inventory["Gold Pickaxe"] ?? new Decimal(0)).gte(1)) return;

    this.bridge.selectItem("Gold Pickaxe");
    this.impact(id, "crystal");

    const fire = this.bumpTouch(id);
    // Only the struck node changes: redraw it alone.
    this.rerender(id);
    // [RecoveredAscensionCrystal.tsx] 'mining' plays on touchCount > 0; the
    // final strike batches it back to 0, so only mining_fall plays.
    if (!fire) {
      playSound("mining");
      return;
    }

    // Before the dispatch: mining deletes the node, and with it its box.
    this.impact(id, "crystal", "break");
    this.minedIds.add(id);
    this.bridge.dispatch("ascensionCrystal.mined", { index: id });
    playSound("mining_fall");
  }
}
