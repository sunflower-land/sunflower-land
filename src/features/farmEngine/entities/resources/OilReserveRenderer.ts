import Decimal from "decimal.js-light";
import { callAtWallTime } from "../../core/wallClock";
import oilReserveFull from "assets/resources/oil/oil_reserve_full.webp";
import oilReserveHalf from "assets/resources/oil/oil_reserve_half.webp";
import oilReserveEmpty from "assets/resources/oil/oil_reserve_empty.webp";
import spurtingWell from "assets/resources/oil/spurting_well.webp";
import oilIcon from "assets/resources/oil.webp";
import type { GameState } from "features/game/types/game";
import {
  computeReadyAt,
  getOilBoostWindows,
  workAccruedAt,
} from "features/game/lib/boostWindows";
import {
  canDrillOilReserve,
  getOilDropAmount,
  getRequiredOilDrillAmount,
  isNextDrillHasBonus,
  OIL_RESERVE_RECOVERY_TIME,
} from "features/game/events/landExpansion/drillOilReserve";
import { queueImage } from "../../core/assets";
import { queueArt, resolveArtObject } from "../../core/animated";
import { playYieldFloat } from "../../components/YieldFloat";
import { playActionSound } from "lib/utils/actionSounds";
import {
  ResourceNodeRenderer,
  type NodeObjects,
  type NodeSlice,
  type RenderContext,
} from "./ResourceNodeRenderer";

/**
 * Oil reserves [OilReserve.tsx + components]. Three static states keyed off
 * remaining WORK (full / half-recovered / empty), the spurting-well overlay
 * when the next drill carries the every-3rd bonus, and a single-click drill.
 */

type OilNode = GameState["oilReserves"][string];

export class OilReserveRenderer extends ResourceNodeRenderer<OilNode> {
  protected readonly rowKind = "oilReserves" as const;
  protected readonly rendererKey = "oil";
  protected readonly tileDims = { width: 2, height: 2 };
  protected readonly hoverKind = "oil" as const;
  protected clickOnlyArt = true;

  private recoveryTimers = new Map<string, () => void>();

  protected selectNodes(game: GameState) {
    return game.oilReserves;
  }

  protected collectAssets(_slice: NodeSlice<OilNode>) {
    [oilReserveFull, oilReserveHalf, oilReserveEmpty, oilIcon].forEach((url) =>
      queueImage(this.scene, url),
    );
    queueArt(this.scene, spurtingWell);
  }

  /**
   * [OilReserve.tsx] the reserve's un-boosted work; one with no marker reads
   * as the raw recovery time.
   */
  private baseDurationMs(node: OilNode) {
    return node.oil.baseDurationMs ?? OIL_RESERVE_RECOVERY_TIME * 1000;
  }

  private workLeftSeconds(node: OilNode, game: GameState, now: number) {
    const done = workAccruedAt({
      startedAt: node.oil.drilledAt,
      at: now,
      windows: getOilBoostWindows(game),
    });
    return Math.max((this.baseDurationMs(node) - done) / 1000, 0);
  }

  protected renderNode(
    id: string,
    node: OilNode,
    objects: NodeObjects,
    ctx: RenderContext,
  ) {
    this.recoveryTimers.get(id)?.();
    this.recoveryTimers.delete(id);

    const game = this.game();
    const now = Date.now();
    const workLeft = this.workLeftSeconds(node, game, now);
    const halfThreshold = this.baseDurationMs(node) / 2000;

    const spurt = objects.extras.get("spurt");
    spurt?.destroy();
    objects.extras.delete("spurt");

    if (workLeft <= 0) {
      this.setArt(objects, ctx, {
        texture: oilReserveFull,
        width: 30,
        centered: true,
      });
      if (isNextDrillHasBonus(node)) {
        // The spurting gusher is an animated webp in the DOM's <img>; play
        // its converted strip here [core/animated.ts].
        const overlay = resolveArtObject(this.scene, undefined, spurtingWell);
        if (overlay) {
          overlay.setOrigin(0, 0);
          overlay.setPosition(
            ctx.box.x + 1,
            ctx.box.y + ctx.box.height - 8.5 - 38,
          );
          overlay.setDepth(ctx.depth + 1);
          overlay.setScale(29 / overlay.width);
          objects.extras.set("spurt", overlay);
        }
      }
      return;
    }

    this.setArt(objects, ctx, {
      texture: workLeft <= halfThreshold ? oilReserveHalf : oilReserveEmpty,
      width: 30,
      centered: true,
      alpha: 0.5,
    });

    // Re-render at the next state boundary (empty->half or half->full).
    // The boundary is a WORK amount; while a boost window (Stag Shrine) runs,
    // work accrues faster than wall time, so convert it to the wall instant
    // it is reached [OilReserve.tsx re-derives work left every second].
    const base = this.baseDurationMs(node);
    const boundaryAt = computeReadyAt({
      startedAt: node.oil.drilledAt,
      baseDurationMs: workLeft > halfThreshold ? base / 2 : base,
      windows: getOilBoostWindows(game),
    });
    // Wall clock, not game time: see core/wallClock.ts.
    this.recoveryTimers.set(
      id,
      callAtWallTime(this.scene, Math.max(boundaryAt, now) + 100, () => {
        const latest = this.bridge.select((state) => this.selector(state))
          .nodes[id];
        const current = this.nodes.get(id);
        // A move or any slice change re-syncs (and re-arms this timer), so
        // the node is still where ctx says it is.
        if (latest && current) this.renderNode(id, latest, current, ctx);
      }),
    );
  }

  /** [RecoveredOilReserve.tsx] only the full reserve offers a drill. */
  protected affordance(id: string) {
    const game = this.game();
    const node = game.oilReserves[id];
    if (!node || this.workLeftSeconds(node, game, Date.now()) > 0) {
      return "default" as const;
    }
    const drills = game.inventory["Oil Drill"] ?? new Decimal(0);
    return drills.gte(getRequiredOilDrillAmount(game).amount)
      ? ("pointer" as const)
      : ("not-allowed" as const);
  }

  protected onNodeClick(id: string) {
    const game = this.game();
    const node = game.oilReserves[id];
    if (!node) return;

    const now = Date.now();
    const drills = game.inventory["Oil Drill"] ?? new Decimal(0);
    // Still recovering, or no drill: show the timer / "Craft drill" popover.
    const ready = canDrillOilReserve(node, game, now);
    if (!ready || drills.lt(getRequiredOilDrillAmount(game).amount)) {
      if (ready) playActionSound("refuse");
      this.showIdleClickPopover(id);
      return;
    }

    const amount = Number(getOilDropAmount(game, node, now).amount);
    this.bridge.dispatch({ type: "oilReserve.drilled", id });
    playActionSound("drill");

    // [OilReserve.tsx] the yield number shows with animations off too.
    {
      const box = this.boxOf(id) ?? this.boxFor(node);
      playYieldFloat(this.scene, {
        x: box.x + 12,
        y: box.y - 2,
        amount: Number(amount),
        icon: oilIcon,
        iconWidth: 7,
        depth: box.y + 100_000,
        // [DepletedOilReserve.tsx] `+${oilAmount}` as JS prints it.
        raw: true,
      });
    }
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
