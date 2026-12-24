import type Phaser from "phaser";
import { SUNNYSIDE } from "assets/sunnyside";
import flipIcon from "assets/icons/flip.webp";
import flippedIcon from "assets/icons/flipped.webp";
import pixelPerfectIcon from "assets/icons/pixel_perfect.webp";
import { ITEM_DETAILS } from "features/game/types/images";
import { PIXEL_SCALE } from "features/game/lib/constants";
import { playActionSound } from "lib/utils/actionSounds";
import type { LandscapingControls } from "../bridge/GameBridge";
import { queueImage } from "../core/assets";
import type { WorldRect } from "../core/coordinates";
import { DEPTHS } from "../core/depths";
import { applyHoverGlow, clearHoverGlow } from "../core/hoverGlow";
import { fitWidth } from "../core/pixelArt";

/**
 * The selected-entity controls in landscaping mode — the drag / flip /
 * pixel-perfect / remove disc row, the four pixel-nudge arrows and the
 * reset disc [MovableComponent].
 *
 * These ride the world: they hang off the selection box and pan and zoom with
 * it, so by the engine's boundary rule they are Phaser, not React.
 *
 * Input note: `makeClickable` is deliberately inert while landscaping is
 * active (world entities must not respond to normal clicks in edit mode), so
 * these wire their own pointer handlers. `pressed` lets the controller's
 * scene-level pointerdown ignore a press that landed on a control — Phaser
 * emits GAMEOBJECT_DOWN before POINTER_DOWN, so the flag is always set in
 * time — otherwise clicking a disc would also BLUR the very selection it
 * belongs to.
 */

/** Disc width [MovableComponent PIXEL_SCALE * 18]. */
const DISC = 18;
/** Tailwind mr-2 between discs: 8 CSS px. */
const DISC_GAP = 8 / PIXEL_SCALE;
/** [translate(0, PIXEL_SCALE * -2)] the row's bottom sits this far above. */
const ROW_LIFT = 2;
/** Nudge arrows: 10 wide, 14 out from the box edge. */
const ARROW = 10;
const ARROW_OUT = 14;
/** The reset disc: 14 wide at top -18, right -18; its cancel glyph 8 at 3,3. */
const RESET_DISC = 14;
const RESET_OUT = 18;

/** Above the selection tint and drag preview (ALWAYS_ON_TOP + 102/103). */
const CONTROL_DEPTH = DEPTHS.ALWAYS_ON_TOP + 110;

/** A glyph inside an 18px disc: `width` at `right` / `top` [MovableComponent]. */
type Glyph = { icon: string; width: number; right: number; top: number };

export type SelectionControlsState = {
  /** The item's box as placed (saved pixel offset included). */
  box: WorldRect;
  /** The same box with the in-session nudge, for the arrows and reset. */
  nudgeBox: WorldRect;
  /** The item is being dragged: the drag disc shows the grabbing hand. */
  dragging: boolean;
  /** Flip is offered for collectibles and the bumpkin kinds (not mobile). */
  hasFlip: boolean;
  isFlipped: boolean;
  /** [MovableComponent isPixelPerfectAllowedFor] */
  hasPixelPerfect: boolean;
  canRemove: boolean;
  /** Kuebiko / Hungry Caterpillar: the first press opens their warning. */
  removeWarns: boolean;
  controls: LandscapingControls | null;
};

export type SelectionControlsHandlers = {
  onFlip(): void;
  onTogglePixelPerfect(): void;
  /** Called on the SECOND press; the first only arms the confirm icon. */
  onRemove(): void;
  /** A press on the drag disc grabs the item [react-draggable node]. */
  onDragPress(pointer: Phaser.Input.Pointer): void;
};

type Control = {
  object: Phaser.GameObjects.Image;
  /** Top-left of the control relative to its anchor corner. */
  place: (state: SelectionControlsState) => { x: number; y: number };
};

export class SelectionControls {
  private controls: Control[] = [];
  private signature = "";
  private confirmRemove = false;
  private state: SelectionControlsState | undefined;

  /** True while a press that started on a control is still unresolved. */
  pressed = false;

  constructor(
    private readonly scene: Phaser.Scene,
    private readonly handlers: SelectionControlsHandlers,
  ) {}

  /** Queue every icon the row can show; call before the first sync. */
  static queueAssets(scene: Phaser.Scene) {
    [
      SUNNYSIDE.icons.disc,
      SUNNYSIDE.icons.drag,
      SUNNYSIDE.icons.dragging,
      SUNNYSIDE.icons.confirm,
      SUNNYSIDE.icons.cancel,
      SUNNYSIDE.icons.arrow_up,
      SUNNYSIDE.icons.arrow_down,
      SUNNYSIDE.icons.arrow_left,
      SUNNYSIDE.icons.arrow_right,
      flipIcon,
      flippedIcon,
      pixelPerfectIcon,
      ITEM_DETAILS["Rusty Shovel"].image,
    ].forEach((url) => queueImage(scene, url));
  }

  /** A new entity is selected: drop any half-armed remove confirmation. */
  reset() {
    this.confirmRemove = false;
    this.signature = "";
  }

  sync(state: SelectionControlsState) {
    this.state = state;
    const { controls } = state;
    // Rebuild only when the SET of controls changes; a plain move just
    // repositions, so hover and the armed confirm survive a drag.
    const signature = [
      state.dragging,
      state.hasFlip,
      state.isFlipped,
      state.hasPixelPerfect,
      state.canRemove,
      this.confirmRemove,
      controls?.pixelPerfect,
      controls?.hasOffset,
      controls?.canNudge.up,
      controls?.canNudge.down,
      controls?.canNudge.left,
      controls?.canNudge.right,
    ].join("|");

    if (signature !== this.signature) {
      this.signature = signature;
      this.build(state);
    }
    this.position(state);
  }

  hide() {
    this.clear();
    this.state = undefined;
    this.signature = "";
    this.confirmRemove = false;
    this.pressed = false;
  }

  destroy() {
    this.hide();
  }

  // ----- internals ---------------------------------------------------------

  private clear() {
    this.controls.forEach(({ object }) => object.destroy());
    this.controls = [];
  }

  private build(state: SelectionControlsState) {
    this.clear();
    const { controls } = state;
    // [MovableComponent] the disc row hides in pixel-perfect mode; only the
    // nudge arrows (and the reset disc) show.
    if (!controls?.pixelPerfect) {
      let slot = 0;
      const nextSlot = () => slot++ * (DISC + DISC_GAP);

      // The drag disc: the open hand, or the grabbing one mid-drag.
      this.addDisc(
        nextSlot(),
        state.dragging
          ? { icon: SUNNYSIDE.icons.dragging, width: 12, right: 4, top: 4 }
          : { icon: SUNNYSIDE.icons.drag, width: 14, right: 2, top: 2 },
        { onPress: (pointer) => this.handlers.onDragPress(pointer) },
      );
      if (state.hasFlip) {
        this.addDisc(
          nextSlot(),
          state.isFlipped
            ? { icon: flippedIcon, width: 12, right: 3, top: 4 }
            : { icon: flipIcon, width: 13, right: 2.5, top: 4 },
          // [MovableComponent] onClick: a press and release on the disc.
          {
            onClick: () => {
              playActionSound("press");
              this.handlers.onFlip();
            },
          },
        );
      }
      if (controls && state.hasPixelPerfect) {
        this.addDisc(
          nextSlot(),
          { icon: pixelPerfectIcon, width: 12, right: 3, top: 3 },
          {
            onPress: () => {
              playActionSound("press");
              this.handlers.onTogglePixelPerfect();
            },
          },
        );
      }
      if (state.canRemove) {
        this.addDisc(
          nextSlot(),
          {
            icon: this.confirmRemove
              ? SUNNYSIDE.icons.confirm
              : ITEM_DETAILS["Rusty Shovel"].image,
            width: 12,
            right: 3,
            top: 3,
          },
          {
            onClick: () => {
              // [MovableComponent remove] two-step: arm, then commit. The
              // first click on Kuebiko / Hungry Caterpillar also mounts
              // their warning, whose Remove commits.
              if (!this.confirmRemove) {
                playActionSound("press");
                this.confirmRemove = true;
                this.signature = "";
                if (this.state) this.sync(this.state);
                if (state.removeWarns) this.handlers.onRemove();
                return;
              }
              this.handlers.onRemove();
            },
          },
        );
      }
    }

    if (controls?.pixelPerfect) {
      const { canNudge } = controls;
      // Game y is inverted: visually up is +y [publishControls].
      if (canNudge.up) this.addArrow(SUNNYSIDE.icons.arrow_up, 0, 1);
      if (canNudge.down) this.addArrow(SUNNYSIDE.icons.arrow_down, 0, -1);
      if (canNudge.left) this.addArrow(SUNNYSIDE.icons.arrow_left, -1, 0);
      if (canNudge.right) this.addArrow(SUNNYSIDE.icons.arrow_right, 1, 0);
      // [MovableComponent] the reset disc, top-right, once there is an offset.
      if (controls.hasOffset) this.addResetDisc();
    }
  }

  /**
   * Disc background + glyph; the background carries the input. `left` is
   * the disc's offset along the row, which starts at the box's right edge
   * with its bottom ROW_LIFT above the box top.
   */
  private addDisc(
    left: number,
    glyph: Glyph,
    action:
      | { onPress: (pointer: Phaser.Input.Pointer) => void }
      | { onClick: () => void },
    active = false,
  ) {
    if (!this.scene.textures.exists(SUNNYSIDE.icons.disc)) return;
    const disc = this.scene.add
      .image(0, 0, SUNNYSIDE.icons.disc)
      .setOrigin(0, 0)
      .setDepth(CONTROL_DEPTH);
    fitWidth(disc, DISC);
    const discHeight = disc.displayHeight;
    const rowPlace = (state: SelectionControlsState) => ({
      x: state.box.x + state.box.width + left,
      y: state.box.y - ROW_LIFT - discHeight,
    });

    const icon = this.scene.textures.exists(glyph.icon)
      ? this.scene.add
          .image(0, 0, glyph.icon)
          .setOrigin(0, 0)
          .setDepth(CONTROL_DEPTH + 1)
      : undefined;
    if (icon) fitWidth(icon, glyph.width);

    this.wire(disc, action, () => icon);
    if (active) applyHoverGlow(this.scene, disc);
    this.controls.push({ object: disc, place: rowPlace });
    if (icon) {
      this.controls.push({
        object: icon,
        place: (state) => {
          const origin = rowPlace(state);
          return {
            x: origin.x + DISC - glyph.right - glyph.width,
            y: origin.y + glyph.top,
          };
        },
      });
    }
  }

  /** [MovableComponent] 10px arrows, 14 out from the nudged box's edges. */
  private addArrow(icon: string, dx: number, dy: number) {
    if (!this.scene.textures.exists(icon)) return;
    const arrow = this.scene.add
      .image(0, 0, icon)
      .setOrigin(0, 0)
      .setDepth(CONTROL_DEPTH);
    fitWidth(arrow, ARROW);
    this.wire(arrow, {
      onPress: () => {
        playActionSound("press");
        this.state?.controls?.nudge(dx, dy);
      },
    });
    this.controls.push({
      object: arrow,
      place: ({ nudgeBox: box }) => {
        const centreX = box.x + box.width / 2 - ARROW / 2;
        const centreY = box.y + box.height / 2 - ARROW / 2;
        if (dy > 0) return { x: centreX, y: box.y - ARROW_OUT };
        if (dy < 0) {
          return {
            x: centreX,
            y: box.y + box.height + ARROW_OUT - arrow.displayHeight,
          };
        }
        if (dx < 0) return { x: box.x - ARROW_OUT, y: centreY };
        return { x: box.x + box.width + ARROW_OUT - ARROW, y: centreY };
      },
    });
  }

  /** [MovableComponent resetPixelOffset] disc + cancel glyph. */
  private addResetDisc() {
    if (!this.scene.textures.exists(SUNNYSIDE.icons.disc)) return;
    const disc = this.scene.add
      .image(0, 0, SUNNYSIDE.icons.disc)
      .setOrigin(0, 0)
      .setDepth(CONTROL_DEPTH);
    fitWidth(disc, RESET_DISC);
    const place = ({ nudgeBox: box }: SelectionControlsState) => ({
      x: box.x + box.width + RESET_OUT - RESET_DISC,
      y: box.y - RESET_OUT,
    });
    const icon = this.scene.textures.exists(SUNNYSIDE.icons.cancel)
      ? this.scene.add
          .image(0, 0, SUNNYSIDE.icons.cancel)
          .setOrigin(0, 0)
          .setDepth(CONTROL_DEPTH + 1)
      : undefined;
    if (icon) fitWidth(icon, 8);
    this.wire(
      disc,
      {
        onPress: () => {
          playActionSound("press");
          this.state?.controls?.reset();
        },
      },
      () => icon,
    );
    this.controls.push({ object: disc, place });
    if (icon) {
      this.controls.push({
        object: icon,
        place: (state) => {
          const origin = place(state);
          return { x: origin.x + 3, y: origin.y + 3 };
        },
      });
    }
  }

  private wire(
    object: Phaser.GameObjects.Image,
    action:
      | { onPress: (pointer: Phaser.Input.Pointer) => void }
      | { onClick: () => void },
    glow?: () => Phaser.GameObjects.Image | undefined,
  ) {
    object.setInteractive({ useHandCursor: true });
    // A click is a press AND a release on this same control.
    let pressedHere = false;
    object.on("pointerdown", (pointer: Phaser.Input.Pointer) => {
      this.pressed = true;
      pressedHere = true;
      // The press may destroy this control (the last nudge rebuilds the
      // row), so its own pointerup never fires; clear on any release.
      this.scene.input.once("pointerup", () => {
        this.pressed = false;
        pressedHere = false;
      });
      // [MovableComponent] the pixel-perfect disc, the arrows and the reset
      // act on pointerdown; flip and remove are onClick.
      if ("onPress" in action) action.onPress(pointer);
    });
    object.on("pointerup", () => {
      if (pressedHere && "onClick" in action) action.onClick();
      pressedHere = false;
      this.pressed = false;
    });
    object.on("pointerover", () => {
      applyHoverGlow(this.scene, object);
      const extra = glow?.();
      if (extra) applyHoverGlow(this.scene, extra);
    });
    object.on("pointerout", () => {
      clearHoverGlow(object);
      const extra = glow?.();
      if (extra) clearHoverGlow(extra);
    });
    object.once("destroy", () => clearHoverGlow(object));
  }

  /** Lay every control out from its anchor. */
  private position(state: SelectionControlsState) {
    for (const { object, place } of this.controls) {
      const { x, y } = place(state);
      object.setPosition(x, y);
    }
  }
}
