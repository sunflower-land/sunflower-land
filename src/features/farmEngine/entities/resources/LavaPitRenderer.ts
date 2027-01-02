import type Phaser from "phaser";
import lavaPitAnimation from "assets/resources/lava/lava_pit_animation.webp";
import { SUNNYSIDE } from "assets/sunnyside";
import type { GameState } from "features/game/types/game";
import { ITEM_DETAILS } from "features/game/types/images";
import { readyShake } from "../../core/juice";
import { queueImage } from "../../core/assets";
import { queueArt } from "../../core/animated";
import { ProgressBarSprite } from "../../components/ProgressBarSprite";
import { fitWidth } from "../../core/pixelArt";
import { PIXEL_SCALE } from "features/game/lib/constants";
import { getLavaPitTime } from "features/game/events/landExpansion/startLavaPit";
import { playActionSound } from "lib/utils/actionSounds";
import {
  ResourceNodeRenderer,
  type NodeObjects,
  type NodeSlice,
  type RenderContext,
} from "./ResourceNodeRenderer";

/**
 * Lava pits [lavaPit/LavaPit.tsx]. Idle / running (progress bar) / ready
 * (alert icon) states. Ready pits collect on click; other pits open the modal.
 *
 * PARITY GAP: the running art is an animated webp — static first frame in
 * Phaser until spritesheet art exists.
 */

type LavaPitNode = GameState["lavaPits"][string];

export class LavaPitRenderer extends ResourceNodeRenderer<LavaPitNode> {
  protected readonly rowKind = "lavaPits" as const;
  protected readonly rendererKey = "lavaPit";
  protected readonly tileDims = { width: 2, height: 2 };
  protected readonly hoverKind = null;

  private bars = new Map<string, ProgressBarSprite>();
  /**
   * When each running pit turns ready. Kept apart from the bars, which only
   * exist with Show Timers on [LavaPit.tsx useCountdown runs regardless].
   */
  private deadlines = new Map<string, number>();

  protected selectNodes(game: GameState) {
    return game.lavaPits;
  }

  protected collectAssets(_slice: NodeSlice<LavaPitNode>) {
    queueArt(this.scene, lavaPitAnimation);
    queueImage(this.scene, ITEM_DETAILS["Lava Pit"].image);
    queueImage(this.scene, SUNNYSIDE.icons.expression_alerted);
    queueImage(this.scene, SUNNYSIDE.ui.emptyBar);
  }

  protected renderNode(
    id: string,
    node: LavaPitNode,
    objects: NodeObjects,
    ctx: RenderContext,
  ) {
    const now = Date.now();
    const secondsToReady = ((node?.readyAt ?? 0) - now) / 1000;
    const running = secondsToReady > 0;
    const ready = !!node?.readyAt && secondsToReady <= 0 && !node?.collectedAt;

    // [LavaPit.tsx] width 36, but the img's max-width clamps the 36x35 art to
    // the 32px box, drawn from its top-left. At native size it spilled past
    // its 2x2 tiles, so it is drawn at the DOM's size.
    this.setArt(objects, ctx, {
      texture: running ? lavaPitAnimation : ITEM_DETAILS["Lava Pit"].image,
      width: 32,
      top: 0,
      left: 0,
      fit: true,
    });

    // Kept while ready (recreating it each sync restarted its shake).
    const alert = objects.extras.get("alert") as
      | Phaser.GameObjects.Image
      | undefined;
    if (!ready) {
      alert?.destroy();
      objects.extras.delete("alert");
    } else {
      // [LavaPit.tsx] `-top-2` (8 CSS px) puts the icon's TOP above the box.
      const x = ctx.box.x + ctx.box.width / 2;
      const y = ctx.box.y - 8 / PIXEL_SCALE;
      const icon =
        alert ??
        this.scene.add
          .image(x, y, SUNNYSIDE.icons.expression_alerted)
          .setOrigin(0.5, 0);
      if (!alert) {
        fitWidth(icon, 4);
        // [LavaPit.tsx] the `ready` shake with animations on.
        readyShake(
          this.scene,
          icon,
          4000,
          () => this.bridge.ui.get().showAnimations,
        );
        objects.extras.set("alert", icon);
      } else if (icon.getData("restAt") !== `${x},${y}`) {
        icon.setPosition(x, y);
      }
      icon.setData("restAt", `${x},${y}`);
      icon.setDepth(ctx.depth + 1);
    }

    if (running) this.deadlines.set(id, node!.readyAt!);
    else this.deadlines.delete(id);

    const bar = this.bars.get(id);
    if (running && this.bridge.ui.get().showTimers) {
      // [LavaPit.tsx] a 36px flex row at left -2, bottom 12 CSS px; the
      // 14px-wide bar root is centred in it and the row has no height (the
      // root is absolute), so the bar's top edge sits on that bottom line.
      const barX = ctx.box.x - 2 + (36 - 14) / 2;
      const barY = ctx.box.y + ctx.box.height - 12 / PIXEL_SCALE;
      const sprite =
        bar ??
        new ProgressBarSprite(this.scene, {
          x: barX,
          y: barY,
          formatLength: secondsToReady <= 24 * 60 * 60 ? "short" : "medium",
          depth: ctx.depth + 1,
        });
      sprite.setPosition(barX, barY);
      this.bars.set(id, sprite);
      this.updateBar(id, node);
    } else {
      bar?.destroy();
      this.bars.delete(id);
    }
  }

  private updateBar(id: string, node: LavaPitNode) {
    const bar = this.bars.get(id);
    if (!bar || !node?.readyAt) return;
    const now = Date.now();
    // [LavaPit.tsx useCountdown] whole seconds, rounded up.
    const secondsToReady = Math.max(Math.ceil((node.readyAt - now) / 1000), 0);
    // [LavaPit.tsx] the format follows the countdown, not the bar's birth.
    bar.setFormatLength(secondsToReady <= 24 * 60 * 60 ? "short" : "medium");
    const total = Math.max((node.readyAt - (node.startedAt ?? 0)) / 1000, 0);
    const percentage =
      total > 0 ? Math.min(((total - secondsToReady) / total) * 100, 100) : 0;
    bar.set(percentage, secondsToReady);
  }

  update(_time: number, delta: number) {
    if (this.deadlines.size === 0) return;
    if (!this.secondElapsed(delta)) return;
    const game = this.game();
    for (const id of this.bars.keys()) {
      this.updateBar(id, game.lavaPits[id]);
    }
    // A pit turning ready flips to its idle-with-"!" art.
    const now = Date.now();
    if ([...this.deadlines.values()].some((readyAt) => readyAt <= now)) {
      this.deadlines.clear(); // rebuilt by the sync
      void this.sync(this.bridge.select((state) => this.selector(state)));
    }
  }

  protected onNodeRemoved(id: string) {
    this.bars.get(id)?.destroy();
    this.bars.delete(id);
    this.deadlines.delete(id);
  }

  protected onNodeClick(id: string) {
    const game = this.game();
    const pit = game.lavaPits[id];
    if (!pit) return;

    if (pit.startedAt !== undefined && pit.collectedAt === undefined) {
      const readyAt =
        pit.readyAt ?? pit.startedAt + getLavaPitTime({ game }).time;
      if (Date.now() >= readyAt) {
        const next = this.bridge.dispatch({ type: "lavaPit.collected", id });
        if (next.context.state.lavaPits[id]?.collectedAt !== undefined) {
          playActionSound("craft_collect");
        }
        return;
      }
    }

    this.bridge.farmModal.open("lavaPit", id);
  }

  /** [MovableComponent] the bar moves with the dragged node. */
  protected movingObjects(id: string) {
    const bar = this.bars.get(id);
    return bar ? [bar] : [];
  }

  protected onDestroy() {
    this.bars.forEach((bar) => bar.destroy());
    this.bars.clear();
    super.onDestroy();
  }
}
