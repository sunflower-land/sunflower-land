import Phaser from "phaser";
import { PAN_DEAD_ZONE_CSS_PX } from "../core/camera";
import type { WorldRect } from "../core/coordinates";
import { DEPTHS } from "../core/depths";
import { DPR } from "../core/rendering";
import type { FarmScene } from "../scenes/FarmScene";
import { yieldText } from "../components/YieldFloat";
import { translate } from "lib/i18n/translate";

/**
 * Hold a placed item to move it, without entering landscaping mode.
 *
 * A press is a tap until it isn't: once it has rested on an item for
 * `HOLD_SHOW_MS`, a spinner reading "Hold to move" appears below the item
 * (hover popovers open above it) and fills over
 * `HOLD_FILL_MS`. When it is full the item lifts and follows the pointer
 * until release ([LandscapingController.liftSolo] owns the drag from then
 * on). Moving past the camera's pan dead zone first turns the press into a
 * pan and cancels the hold, as does a second finger, a modal, or another
 * gesture claiming the press (the crop sweep). Letting go before the
 * spinner fills is an ordinary tap.
 */

/** The spinner appears once the press has outlived a tap. */
export const HOLD_SHOW_MS = 200;
/** How long the spinner takes to fill once it is shown. */
export const HOLD_FILL_MS = 500;

export type HoldTarget = {
  /** The item's box in world px, so the spinner stands clear below it. */
  bounds: WorldRect;
  /**
   * Show the spinner later than usual, so another hold gesture on the same
   * item (the crop sweep) can claim the press first.
   */
  showAfterMs?: number;
  /** Pick the item up; the pointer is still down. */
  lift(pointer: Phaser.Input.Pointer): void;
};

type HoldToMoveConfig = {
  /** The movable item under a fresh press, or nothing. */
  targetAt(pointer: Phaser.Input.Pointer): HoldTarget | undefined;
};

type Hold = {
  pointer: Phaser.Input.Pointer;
  downTime: number;
  startedAt: number;
  target: HoldTarget;
  /** Where the spinner stands, fixed when it first shows. */
  spot?: { x: number; y: number };
};

/** CSS px the spinner keeps below the press point, clear of the cursor. */
const PRESS_CLEARANCE_CSS = 20;

/** The spinner, in CSS px. */
const SPINNER = {
  radius: 11,
  thickness: 4,
  /** Gap between the item's bottom and the ring. */
  underItem: 6,
  /** Gap between the ring and its label. */
  labelGap: 4,
  /** The label's height, kept inside the bottom of the view. */
  labelHeight: 14,
  track: 0x000000,
  trackAlpha: 0.45,
  fill: 0xffffff,
};

export class HoldToMove {
  private hold: Hold | undefined;
  private ring: Phaser.GameObjects.Graphics | undefined;
  private label: Phaser.GameObjects.Text | undefined;

  constructor(
    private readonly scene: FarmScene,
    private readonly config: HoldToMoveConfig,
  ) {
    scene.input.on(Phaser.Input.Events.POINTER_DOWN, this.onDown);
    scene.events.on(Phaser.Scenes.Events.UPDATE, this.tick);
  }

  private readonly onDown = (pointer: Phaser.Input.Pointer) => {
    // A second finger makes the press a pinch.
    if (this.hold) {
      if (this.hold.pointer !== pointer) this.cancel();
      return;
    }
    if (pointer.button !== 0) return;
    const target = this.config.targetAt(pointer);
    if (!target) return;
    this.hold = {
      pointer,
      downTime: pointer.downTime,
      startedAt: performance.now(),
      target,
    };
  };

  private readonly tick = () => {
    const hold = this.hold;
    if (!hold) return;
    const { pointer } = hold;

    if (
      !pointer.isDown ||
      pointer.downTime !== hold.downTime ||
      !this.scene.input.enabled ||
      // A pan, a pinch, a caught glide, or another gesture's claim.
      this.scene.farmCamera.isPanning ||
      this.scene.landscapingActive ||
      pointer.getDistance() > PAN_DEAD_ZONE_CSS_PX * DPR
    ) {
      this.cancel();
      return;
    }

    const elapsed = performance.now() - hold.startedAt;
    const showAt = hold.target.showAfterMs ?? HOLD_SHOW_MS;
    if (elapsed < showAt) return;

    const fraction = Math.min(1, (elapsed - showAt) / HOLD_FILL_MS);
    hold.spot ??= this.spinnerSpot(hold);
    this.drawSpinner(hold.spot, fraction);
    if (fraction < 1) return;

    this.cancel();
    hold.target.lift(pointer);
  };

  /**
   * Centred under the item and clear of its bottom (hover popovers open
   * above an item), and clear below the cursor too, kept inside the bottom
   * of the view with room for the label.
   */
  private spinnerSpot(hold: Hold) {
    const camera = this.scene.cameras.main;
    const cssToWorld = DPR / camera.zoom;
    const radius = SPINNER.radius * cssToWorld;
    const press = camera.getWorldPoint(hold.pointer.x, hold.pointer.y);
    const { bounds } = hold.target;
    const underItem =
      bounds.y + bounds.height + SPINNER.underItem * cssToWorld + radius;
    const underPress = press.y + PRESS_CLEARANCE_CSS * cssToWorld + radius;
    const view = camera.worldView;
    const margin = radius * 2;
    const lowest =
      view.bottom -
      radius -
      (SPINNER.labelGap + SPINNER.labelHeight + 4) * cssToWorld;
    return {
      x: Phaser.Math.Clamp(
        bounds.x + bounds.width / 2,
        view.x + margin,
        view.right - margin,
      ),
      y: Math.min(Math.max(underItem, underPress), lowest),
    };
  }

  private drawSpinner(spot: { x: number; y: number }, fraction: number) {
    const cssToWorld = DPR / this.scene.cameras.main.zoom;
    const radius = SPINNER.radius * cssToWorld;
    const thickness = SPINNER.thickness * cssToWorld;
    this.ring ??= this.scene.add
      .graphics()
      .setDepth(DEPTHS.ALWAYS_ON_TOP + 200);
    if (!this.label) {
      // [styles.css .yield-text] the farm's in-world label face, sized in
      // CSS px like the ring and drawn at the screen's density.
      this.label = yieldText(
        this.scene,
        0,
        translate("landscaping.holdToMove"),
        "#ffffff",
      )
        .setResolution(DPR)
        .setOrigin(0.5, 0)
        .setDepth(DEPTHS.ALWAYS_ON_TOP + 200);
    }
    this.label
      .setScale(cssToWorld)
      .setPosition(spot.x, spot.y + radius + SPINNER.labelGap * cssToWorld);
    this.ring.clear();
    this.ring.lineStyle(thickness, SPINNER.track, SPINNER.trackAlpha);
    this.ring.strokeCircle(spot.x, spot.y, radius);
    if (fraction <= 0) return;
    this.ring.lineStyle(thickness, SPINNER.fill, 1);
    this.ring.beginPath();
    this.ring.arc(
      spot.x,
      spot.y,
      radius,
      -Math.PI / 2,
      -Math.PI / 2 + fraction * Math.PI * 2,
    );
    this.ring.strokePath();
  }

  private cancel() {
    this.hold = undefined;
    this.ring?.destroy();
    this.ring = undefined;
    this.label?.destroy();
    this.label = undefined;
  }

  destroy() {
    this.cancel();
    this.scene.input?.off(Phaser.Input.Events.POINTER_DOWN, this.onDown);
    this.scene.events.off(Phaser.Scenes.Events.UPDATE, this.tick);
  }
}
