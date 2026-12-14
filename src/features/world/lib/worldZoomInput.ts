import Phaser from "phaser";
import type VirtualJoystick from "phaser3-rex-plugins/plugins/virtualjoystick.js";
import { DPR } from "features/farmEngine/core/rendering";
import {
  PINCH_DEAD_ZONE_CSS_PX,
  PINCH_ZOOM_SENSITIVITY,
  easeUserZoom,
  pinchClearedDeadZone,
  pinchUserZoom,
  wheelDeltaCssPx,
  wheelZoomTarget,
  type UserZoomRange,
} from "features/farmEngine/core/userZoom";
import { WORLD_WHEEL_ZOOM_SENSITIVITY } from "./worldZoom";

/**
 * Two fingers that land this close together (ms) are one pinch even when the
 * first landed on the joystick. A finger that has been on the joystick for
 * longer is walking: a second finger then taps the world as usual.
 */
const JOYSTICK_PINCH_GRACE_MS = 200;

/** What the zoom input needs from its scene [BaseScene]. */
export type WorldZoomHost = {
  scene: Phaser.Scene;
  /** How far this scene and viewport may zoom [worldZoom.ts]. */
  range(): UserZoomRange;
  /** The zoom being drawn. */
  getZoom(): number;
  /** Draw at this zoom (clamped to the range by the scene). */
  setZoom(zoom: number): void;
  joystick(): VirtualJoystick | undefined;
  /** A pinch began: drop anything the first finger's press opened. */
  onPinchStart(): void;
};

/**
 * The player's own zoom in a world scene, the farm's gestures
 * [farmEngine/core/camera.ts] without its panning: the camera follows the
 * player, so every zoom is centred on them.
 *
 * - wheel over the canvas: eased, a plain wheel and a trackpad pinch
 *   (ctrl+wheel) alike. A wheel over React UI never reaches the canvas.
 * - two-finger pinch: multiplicative, past a dead zone. While two fingers
 *   are down (and until every finger lifts) nothing in the world is hit
 *   tested, so a pinch neither clicks, nor grabs the joystick; one that
 *   catches the joystick mid-grab releases it.
 */
export class WorldZoomInput {
  private target: number | undefined;
  private pinch:
    | { startDistance: number; startZoom: number; armed: boolean }
    | undefined;
  /** The press in progress became a pinch: no taps until all fingers lift. */
  private multiTouchPress = false;
  private detach: (() => void) | undefined;

  constructor(private readonly host: WorldZoomHost) {}

  /**
   * True while a pinch owns the touch: the scene's own pointer handlers
   * (player clicks) ignore the press.
   */
  get isPinching(): boolean {
    return this.multiTouchPress || this.pinchCandidate();
  }

  attach() {
    const { scene } = this.host;
    const input = scene.input;
    // Two touch pointers for a pinch. Pointers belong to the game's input
    // manager, which outlives a scene: only add the second one once.
    if (input.manager.pointersTotal < 2) input.addPointer(1);

    const onPointerDown = () => {
      if (this.pinch || !this.pinchCandidate()) return;
      const [first, second] = this.downPointers();
      if (!first || !second) return;
      this.pinch = {
        startDistance: distanceBetween(first, second),
        startZoom: this.host.getZoom(),
        armed: false,
      };
      this.multiTouchPress = true;
      this.target = undefined;
      this.releaseJoystick();
      this.host.onPinchStart();
    };

    const onPointerMove = () => {
      const pinch = this.pinch;
      if (!pinch) return;
      const [first, second] = this.downPointers();
      if (!first || !second) return;
      // Something may have grabbed the joystick before the pinch began.
      this.releaseJoystick();

      const distance = distanceBetween(first, second);
      if (!pinch.armed) {
        if (
          !pinchClearedDeadZone(
            pinch.startDistance,
            distance,
            PINCH_DEAD_ZONE_CSS_PX * DPR,
          )
        ) {
          return;
        }
        // Measure from here, so the zoom doesn't jump by the dead zone.
        pinch.armed = true;
        pinch.startDistance = distance;
        pinch.startZoom = this.host.getZoom();
        return;
      }
      this.host.setZoom(
        pinchUserZoom({
          startZoom: pinch.startZoom,
          startDistance: pinch.startDistance,
          distance,
          range: this.host.range(),
        }),
      );
    };

    const onPointerUp = () => {
      const down = this.downPointers().filter(Boolean).length;
      if (down < 2) this.pinch = undefined;
      if (down === 0) this.multiTouchPress = false;
    };

    const onWheel = (
      pointer: Phaser.Input.Pointer,
      _objects: Phaser.GameObjects.GameObject[],
      _deltaX: number,
      deltaY: number,
    ) => {
      const native = pointer.event as WheelEvent | undefined;
      // Only a wheel over the game itself: chat, modals and scroll panels
      // sit over the canvas and keep their own wheel.
      if (!native || native.target !== scene.game.canvas) return;
      // Phaser already cancels a wheel over its canvas (so a trackpad pinch
      // doesn't zoom the page); be explicit for ctrl+wheel all the same.
      if (native.ctrlKey) native.preventDefault?.();
      const cssHeight = scene.scale.height * (scene.game.scale.zoom || 1);
      const range = this.host.range();
      this.target = wheelZoomTarget({
        from: this.target ?? this.host.getZoom(),
        deltaCssPx: wheelDeltaCssPx(deltaY, native.deltaMode, cssHeight),
        sensitivity: native.ctrlKey
          ? PINCH_ZOOM_SENSITIVITY
          : WORLD_WHEEL_ZOOM_SENSITIVITY,
        range,
      });
    };

    // Phaser hit tests every press and move against the interactive
    // objects; during a pinch the fingers point at nothing.
    const hitTestPointer = input.hitTestPointer.bind(input);
    input.hitTestPointer = (pointer: Phaser.Input.Pointer) =>
      this.isPinching ? [] : hitTestPointer(pointer);

    const onUpdate = (_time: number, delta: number) => {
      if (this.target === undefined) return;
      const next = easeUserZoom(this.host.getZoom(), this.target, delta);
      if (next === this.target) this.target = undefined;
      this.host.setZoom(next);
    };

    input.on(Phaser.Input.Events.POINTER_DOWN, onPointerDown);
    input.on(Phaser.Input.Events.POINTER_MOVE, onPointerMove);
    input.on(Phaser.Input.Events.POINTER_UP, onPointerUp);
    input.on(Phaser.Input.Events.POINTER_WHEEL, onWheel);
    scene.events.on(Phaser.Scenes.Events.UPDATE, onUpdate);

    this.detach = () => {
      input.off(Phaser.Input.Events.POINTER_DOWN, onPointerDown);
      input.off(Phaser.Input.Events.POINTER_MOVE, onPointerMove);
      input.off(Phaser.Input.Events.POINTER_UP, onPointerUp);
      input.off(Phaser.Input.Events.POINTER_WHEEL, onWheel);
      input.hitTestPointer = hitTestPointer;
      scene.events.off(Phaser.Scenes.Events.UPDATE, onUpdate);
    };
  }

  /**
   * The viewport was resized: drop an eased wheel zoom in flight and a pinch
   * measured against the old zoom. Taps stay off until every finger lifts.
   */
  cancelZoom() {
    this.target = undefined;
    this.pinch = undefined;
  }

  destroy() {
    this.detach?.();
    this.detach = undefined;
    this.pinch = undefined;
    this.target = undefined;
    this.multiTouchPress = false;
  }

  /**
   * Two touch pointers are down and they are a pinch: not a finger that has
   * been walking on the joystick plus a tap [JOYSTICK_PINCH_GRACE_MS].
   */
  private pinchCandidate(): boolean {
    const [first, second] = this.downPointers();
    if (!first || !second) return false;
    const held = this.host.joystick()?.pointer;
    if (!held || this.pinch) return true;
    return (
      Math.abs(first.downTime - second.downTime) <= JOYSTICK_PINCH_GRACE_MS
    );
  }

  private releaseJoystick() {
    const joystick = this.host.joystick() as
      | (VirtualJoystick & {
          touchCursor?: { onKeyUp(pointer: Phaser.Input.Pointer): void };
        })
      | undefined;
    const held = joystick?.pointer;
    if (held) joystick?.touchCursor?.onKeyUp(held);
  }

  private downPointers(): [
    Phaser.Input.Pointer | undefined,
    Phaser.Input.Pointer | undefined,
  ] {
    const { pointer1, pointer2 } = this.host.scene.input;
    const down = [pointer1, pointer2].filter(
      (pointer): pointer is Phaser.Input.Pointer => !!pointer?.isDown,
    );
    return [down[0], down[1]];
  }
}

const distanceBetween = (a: Phaser.Input.Pointer, b: Phaser.Input.Pointer) =>
  Phaser.Math.Distance.Between(a.x, a.y, b.x, b.y);
