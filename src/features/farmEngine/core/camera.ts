import Phaser from "phaser";
import { PIXEL_SCALE } from "features/game/lib/constants";
import type { MachineState } from "features/game/lib/gameMachine";
import type { AnchorRegistry, ScreenRect } from "../bridge/anchors";
import type { TemperateSeasonName } from "features/game/types/game";
import {
  WORLD_TILE,
  getGameboardWorldBounds,
  type WorldRect,
} from "./coordinates";
import { DPR, IS_COARSE_POINTER } from "./rendering";

/**
 * Viewport parity with the DOM farm:
 * - base magnification is PIXEL_SCALE (2.625) — one source pixel renders at
 *   2.625 CSS px at user zoom 1, exactly like GRID_WIDTH_PX = 16 * 2.625.
 *   The camera additionally zooms by DPR because the backing store is at
 *   physical resolution (core/rendering.ts) — camera/pointer maths below are
 *   in BUFFER pixels; only the anchor projection converts to CSS px;
 * - user zoom multiplies that, clamped 0.5..1 (ZoomProvider's pinch range);
 * - drag to pan (react-indiana-drag-scroll's role); a plain wheel gesture —
 *   a trackpad two-finger scroll — PANS exactly like the DOM farm's scroll
 *   container, while ctrl+wheel (how macOS delivers a trackpad pinch, and
 *   ctrl+scroll on a mouse) zooms, as does a two-pointer touch pinch;
 * - the viewport is clamped to the gameboard (84x56 tiles + expansion margin);
 * - position survives an interior visit via sessionStorage, one-shot restore,
 *   mirroring islandScroll.ts; first visit opens where the DOM's
 *   scrollIntoView(GenesisBlock) lands [farmOpeningCentre].
 *
 * Also owns the anchor projection: whenever the camera moves or zooms, every
 * registered world anchor is reprojected so overlay UI tracks the world.
 */

const CAMERA_STORAGE_KEY = "sunflower-land:phaser-farm-camera";

/**
 * [islandScroll.ts getIslandScrollKey] one slot for the player's own farm and
 * one per visited farm, so neither a visit's view nor another visited farm's
 * carries over. `visitedFarmId` is undefined on the own farm.
 */
const storageKey = (visitedFarmId: number | undefined) =>
  visitedFarmId === undefined
    ? `${CAMERA_STORAGE_KEY}:own`
    : `${CAMERA_STORAGE_KEY}:visit:${visitedFarmId}`;

const MIN_USER_ZOOM = 0.5;
const MAX_USER_ZOOM = 1;
/** Multiplicative pinch feel: zoom *= exp(-delta * this). */
const PINCH_ZOOM_SENSITIVITY = 0.01;
/** Time constant of the eased wheel zoom (63% of the way per this many ms). */
const ZOOM_EASE_MS = 55;

/**
 * Dead zone before a press turns into a pan, in CSS px (scaled by DPR into
 * buffer px). Finger jitter during fast taps stays a tap; a deliberate drag
 * crosses it immediately. Shared with clickable.ts, which uses the same
 * threshold to tell a tap-release from a pan-release.
 *
 * Wider on touch: a thumb tapping quickly through a field of crops rolls a
 * good 6-8px between landing and lifting, and at 6px those taps were being
 * read as small drags.
 *
 * Mouse: 10px, the classic farm's react-indiana-drag-scroll
 * `activationDistance`. At 6px a quick click that slid a little became a
 * drag and the click was lost (player report).
 */
export const PAN_DEAD_ZONE_CSS_PX = IS_COARSE_POINTER ? 12 : 10;

/**
 * A release only flings the camera after a real drag of at least this many
 * CSS px. A fast tap that just clears the dead zone carries a high
 * instantaneous speed, and gliding on it sent the farm sliding away
 * mid-harvest. (No minimum duration: a deliberate flick is quick too.)
 */
const GLIDE_MIN_TRAVEL_CSS_PX = 40;

/**
 * Two fingers count as a pinch only once the distance between them changes
 * by this much (CSS px). Rapid taps with alternating fingers overlap for a
 * moment, and treating that as a pinch zoomed the view on every jitter.
 */
const PINCH_DEAD_ZONE_CSS_PX = 16;

/**
 * A mouse wheel moves in notches (about 100 CSS px each in Chrome). The DOM
 * farm's scroll container animated each notch; applied at once, the farm
 * jumped. A wheel step this big or bigger eases in over WHEEL_EASE_MS
 * (63% of the way per this many ms); trackpad scrolls arrive as a stream of
 * small steps and still pan 1:1 with no lag.
 */
const WHEEL_NOTCH_MIN_CSS_PX = 40;
const WHEEL_EASE_MS = 45;
/** WheelEvent.DOM_DELTA_LINE (Firefox mouse wheels): CSS px per line. */
const WHEEL_LINE_CSS_PX = 33;

/** Duration of the ease when the camera centres on a clicked node. */
const CENTER_PAN_MS = 450;

/**
 * Momentum panning, touch only (the DOM farm's native touch scroll had
 * inertia; its mouse drag [react-indiana-drag-scroll] stopped dead on
 * release). Release velocity comes from the pointer's travel over the last
 * GLIDE_SAMPLE_WINDOW_MS, then decays exponentially; a glide travels about
 * speed x its time constant. A new touch catches the glide.
 *
 * Two player reports pull opposite ways: one flat friction that suited a
 * gentle swipe ("glides so far when I barely swipe") made a hard flick crawl
 * ("three swipes to cross the farm", "slow motion"). Native scrolling solves
 * both by gliding superlinearly with speed, so the time constant scales with
 * the release speed: GLIDE_TAU_MIN_MS at or below GLIDE_SLOW_SPEED_CSS, up to
 * GLIDE_TAU_MAX_MS (iOS's 0.998/ms) at GLIDE_FAST_SPEED_CSS and above.
 */
const GLIDE_SAMPLE_WINDOW_MS = 120;
const GLIDE_TAU_MIN_MS = 125;
const GLIDE_TAU_MAX_MS = 500;
/** Release speeds (CSS px/ms) that map to the shortest / longest glide. */
const GLIDE_SLOW_SPEED_CSS = 0.6;
const GLIDE_FAST_SPEED_CSS = 2.5;
/** Below this speed the glide rests (world px/ms). */
const GLIDE_MIN_SPEED = 0.02;
/**
 * Flick speed cap in CSS px/ms, so a wild swipe can't launch the camera
 * (Android's default max fling is 8 dp/ms; 3 capped a flick at a few hundred
 * px of glide).
 */
const GLIDE_MAX_SPEED_CSS = 6;
/**
 * Fling boosting, as in iOS and Chrome: a quick re-flick in the same
 * direction as the glide it caught adds that glide's speed, so repeated
 * swipes build up speed instead of each starting from rest. Only when the
 * touch that caught it lifted within this long and heads within ~45° of it.
 */
const GLIDE_BOOST_WINDOW_MS = 400;
const GLIDE_BOOST_MIN_COS = 0.7;

type PanSample = { time: number; x: number; y: number };

type SavedCamera = { scrollX: number; scrollY: number; userZoom: number };

/**
 * [ZoomContext] one zoom for every surface: the DOM farm scales a single
 * GameBoard spring that the farm, the interiors and the cave all read, so
 * walking into a building keeps the zoom. Module scope, like the engine.
 */
let sharedUserZoom = 1;

/**
 * A surface with a board of its own [Cave.tsx]: fixed bounds instead of the
 * farm's gameboard, and a fixed opening view (the world point shown at the
 * viewport's top-left, the DOM's `scrollIntoView` start/start) instead of the
 * saved one. Such a surface neither reads nor writes the saved farm view.
 */
export type FixedCameraView = {
  bounds: WorldRect;
  /** Omitted: the view opens centred on `centre`. */
  openAt?: { x: number; y: number };
  /** The world point the view opens centred on. Omitted: the origin. */
  centre?: { x: number; y: number };
};

/**
 * [Interior.tsx / BarnInside.tsx / PetHouseInside.tsx ...] every room sits
 * on a fixed 84x56 board centred on its GenesisBlock — the world origin
 * here — rather than the farm's expansion-sized gameboard.
 */
export const ROOM_CAMERA_VIEW: FixedCameraView = {
  bounds: getGameboardWorldBounds(0),
};

/**
 * [PetHouseInside.tsx] the GenesisBlock the DOM scrolls into view is the room
 * img itself, and it carries a `left: halfTile` nudge: the view centres the
 * nudged room, which leaves the world origin half a tile left of centre.
 */
export const PET_HOUSE_CAMERA_VIEW: FixedCameraView = {
  ...ROOM_CAMERA_VIEW,
  centre: { x: WORLD_TILE / 2, y: 0 },
};

/**
 * [Land.tsx useLayoutEffect -> scrollIntoView(GenesisBlock, "auto")] where the
 * farm's first view is centred, in world px.
 *
 * The DOM scrolls in a layout effect, before the land image has loaded:
 * NaturalImage has no size yet, so the GenesisBlock img is a 0x0 box at the
 * top-left of its translate(-50%) wrapper. That wrapper is then only as wide
 * as its in-flow children — the Snorkler and SharkBumpkin popover shells in
 * Water.tsx, 24 source px wide, which only render outside winter — so the
 * point scrolled to the middle sits half of that left of the origin. Chrome's
 * centring also lands the point one CSS px above the middle (measured at
 * 390x844 and 1200x800). The land then loads and keeps that scroll.
 */
export function farmOpeningCentre(season: TemperateSeasonName) {
  const wrapperWidth = season === "winter" ? 0 : 24;
  return { x: -wrapperWidth / 2, y: 1 / PIXEL_SCALE };
}

export class FarmCameraController {
  private userZoom = sharedUserZoom;

  /** A pan or wheel moved the camera; anchors reproject once per frame. */
  private anchorsDirty = false;
  /** Camera state at the last hover re-test [see pollHoverAfterMove]. */
  private lastView = { x: NaN, y: NaN, zoom: NaN };

  /** Set while landscaping drags a ghost/item so panning doesn't fight it. */
  panSuspended = false;

  /**
   * Set while a hold-and-drag world gesture (the crop sweep) owns the press
   * in progress: the drag doesn't pan, and its release is not a tap.
   */
  pressClaimed = false;

  /**
   * Fired when the user moves the viewport themselves — a drag crossing the
   * pan dead zone, a wheel scroll, or any zoom. The scene uses it to dismiss
   * transient UI (the SFT popover) that shouldn't ride along with a pan.
   * NOT fired by programmatic moves (panToWorldRect, restore).
   */
  onUserGesture: (() => void) | undefined;

  /** Pinch baseline, captured when a second pointer goes down. */
  private pinchStartDistance = 0;
  private pinchStartZoom = 1;
  /** The pinch has cleared its dead zone and is driving the zoom. */
  private pinchArmed = false;

  /** True once the current gesture has left the tap dead zone. */
  private panArmed = false;

  /** Eased wheel zoom: where it is heading, and the screen point it pins. */
  private zoomTarget: number | undefined;
  private zoomAnchor:
    | { x: number; y: number; worldX: number; worldY: number }
    | undefined;

  /** Recent pointer positions (buffer px) for release-velocity sampling. */
  private panSamples: PanSample[] = [];

  /** Wheel-notch pan still to apply, world px [WHEEL_EASE_MS]. */
  private wheelPanX = 0;
  private wheelPanY = 0;

  /** Momentum glide velocity, world px/ms. Zero when at rest. */
  private glideVx = 0;
  private glideVy = 0;
  /** Per-ms decay of the glide in flight, set from its release speed. */
  private glideDecay = 1;
  /** The glide the press in progress caught, for fling boosting. */
  private caughtGlide: { vx: number; vy: number; time: number } | undefined;

  /** Active centre-on-node ease, or undefined when at rest. */
  private panTween:
    | {
        fromX: number;
        fromY: number;
        toX: number;
        toY: number;
        elapsed: number;
      }
    | undefined;

  private detachInput: (() => void) | undefined;

  private fixedView: FixedCameraView | undefined;
  /** Only the farm keeps its view across visits [islandScroll.ts]. */
  private persistView = true;
  /**
   * The slot this scene's farm saves into and restores from, fixed when the
   * camera attaches. Read at save time instead, a scene torn down after
   * END_VISIT wrote the visited farm's view into the own farm's slot.
   */
  private slot = storageKey(undefined);

  constructor(
    private readonly scene: Phaser.Scene,
    private readonly anchors: AnchorRegistry,
  ) {}

  /**
   * @param persistView the farm restores and saves its view; an interior
   * [BarnInside.tsx / Home.tsx ...] opens centred on its GenesisBlock every
   * time and leaves the farm's saved view alone. Interiors used to share the
   * farm's slot, so the barn opened wherever the farm had been scrolled to.
   */
  attach(
    expansionCount: number,
    fixedView?: FixedCameraView,
    persistView = true,
    /** The farm's first view [farmOpeningCentre]. */
    openingCentre = { x: 0, y: 0 },
  ) {
    this.fixedView = fixedView;
    this.persistView = persistView;
    this.slot = storageKey(this.visitedFarmId());
    this.userZoom = sharedUserZoom;
    this.keepTrueScroll();
    this.setExpansionCount(expansionCount);
    this.applyZoom();

    if (fixedView?.openAt) {
      this.openAt(fixedView.openAt);
    } else if (fixedView) {
      const centre = fixedView.centre ?? { x: 0, y: 0 };
      this.scene.cameras.main.centerOn(centre.x, centre.y);
    } else if (!persistView || !this.restore()) {
      this.scene.cameras.main.centerOn(openingCentre.x, openingCentre.y);
    }

    this.anchors.setProjection((world) => this.projectWorldRect(world));

    const input = this.scene.input;
    // Two active pointers for pinch. Pointers belong to the game-wide input
    // manager, which now outlives a scene — only add the second one once.
    if (input.manager.pointersTotal < 2) input.addPointer(1);

    const onPointerDown = (pointer: Phaser.Input.Pointer) => {
      this.panArmed = false;
      // A finger landing catches a glide, exactly like native scrolling, and
      // like native momentum the press that stops it is not a tap.
      this.pressCaughtGlide = this.glideVx !== 0 || this.glideVy !== 0;
      this.caughtGlide = this.pressCaughtGlide
        ? { vx: this.glideVx, vy: this.glideVy, time: performance.now() }
        : undefined;
      this.stopGlide();
      this.stopWheelPan();
      this.panSamples = [
        { time: performance.now(), x: pointer.x, y: pointer.y },
      ];
      const [first, second] = this.activePointers();
      // A second finger makes this a pinch: neither finger's release is a
      // tap [a pinch never fires a DOM click]. The next lone press resets it.
      this.pressMultiTouch = !!(first && second);
      if (first && second) {
        this.pinchStartDistance = Phaser.Math.Distance.Between(
          first.x,
          first.y,
          second.x,
          second.y,
        );
        this.pinchStartZoom = this.userZoom;
        this.pinchArmed = false;
      }
    };

    const onPointerMove = (pointer: Phaser.Input.Pointer) => {
      const [first, second] = this.activePointers();

      if (first && second) {
        const distance = Phaser.Math.Distance.Between(
          first.x,
          first.y,
          second.x,
          second.y,
        );
        if (this.pinchStartDistance <= 0) return;
        if (!this.pinchArmed) {
          const change = Math.abs(distance - this.pinchStartDistance);
          if (change < PINCH_DEAD_ZONE_CSS_PX * DPR) return;
          // Measure from here, so the zoom doesn't jump by the dead zone.
          this.pinchArmed = true;
          this.pinchStartDistance = distance;
          this.pinchStartZoom = this.userZoom;
          return;
        }
        this.setUserZoom(
          this.pinchStartZoom * (distance / this.pinchStartDistance),
        );
        return;
      }

      if (!pointer.isDown || this.panSuspended || this.pressClaimed) return;
      // [react-indiana-drag-scroll buttons={[0]}] only the primary button
      // (and touch) drags the farm.
      if (pointer.button !== 0) return;

      // A right-click's context menu swallows the button release, so Phaser
      // still thinks a button is held and plain mouse moves dragged the map
      // (player report). Trust the browser: a mouse moving with no button
      // pressed is not a drag.
      const native = pointer.event as MouseEvent | undefined;
      if (
        !pointer.wasTouch &&
        native &&
        "buttons" in native &&
        native.buttons === 0
      ) {
        this.panArmed = false;
        return;
      }

      // Tap dead zone: don't start panning until the pointer has clearly
      // moved from where it went down — fast taps jitter a few px and were
      // turning into mini drags.
      if (!this.panArmed) {
        const travelled = Phaser.Math.Distance.Between(
          pointer.x,
          pointer.y,
          pointer.downX,
          pointer.downY,
        );
        if (travelled < PAN_DEAD_ZONE_CSS_PX * DPR) return;
        this.panArmed = true;
        this.onUserGesture?.();
      }

      const camera = this.scene.cameras.main;
      camera.scrollX -= (pointer.x - pointer.prevPosition.x) / camera.zoom;
      camera.scrollY -= (pointer.y - pointer.prevPosition.y) / camera.zoom;
      this.anchorsDirty = true;

      // Trim in place: a fresh filtered array per move was garbage on every
      // pointer event of a pan.
      const now = performance.now();
      const samples = this.panSamples;
      samples.push({ time: now, x: pointer.x, y: pointer.y });
      let stale = 0;
      while (
        stale < samples.length &&
        now - samples[stale].time > GLIDE_SAMPLE_WINDOW_MS
      ) {
        stale += 1;
      }
      if (stale > 0) samples.splice(0, stale);
    };

    const onPointerUp = (pointer: Phaser.Input.Pointer) => {
      const wasPan = this.panArmed && !this.panSuspended;
      this.panArmed = false;
      const samples = this.panSamples;
      this.panSamples = [];
      const caught = this.caughtGlide;
      this.caughtGlide = undefined;
      // Only a clean single-pointer pan release flings; lifting one finger
      // of a pinch (or a tap) must not.
      const [remaining] = this.activePointers();
      if (!remaining) this.pinchArmed = false;
      if (!wasPan || remaining) return;
      // [react-indiana-drag-scroll] a mouse drag has no momentum.
      if (!pointer.wasTouch) return;
      const travelled = Phaser.Math.Distance.Between(
        pointer.x,
        pointer.y,
        pointer.downX,
        pointer.downY,
      );
      if (travelled < GLIDE_MIN_TRAVEL_CSS_PX * DPR) return;
      // Samples are only recorded on moves, so a finger that stopped and
      // held still still has its pre-pause travel buffered. Measure up to
      // the release itself and drop anything older than the window: a
      // stop-then-lift has no recent travel and rests, like native scroll.
      const now = performance.now();
      samples.push({ time: now, x: pointer.x, y: pointer.y });
      const recent = samples.filter(
        (sample) => now - sample.time <= GLIDE_SAMPLE_WINDOW_MS,
      );
      this.startGlide(
        recent,
        caught && now - caught.time <= GLIDE_BOOST_WINDOW_MS
          ? caught
          : undefined,
      );
    };

    const onWheel = (
      pointer: Phaser.Input.Pointer,
      _objects: Phaser.GameObjects.GameObject[],
      deltaX: number,
      deltaY: number,
    ) => {
      const native = pointer.event as WheelEvent | undefined;
      if (native?.ctrlKey) native.preventDefault?.();
      this.applyWheel(
        deltaX,
        deltaY,
        !!native?.ctrlKey,
        pointer.x,
        pointer.y,
        native?.deltaMode ?? 0,
      );
    };

    input.on(Phaser.Input.Events.POINTER_DOWN, onPointerDown);
    input.on(Phaser.Input.Events.POINTER_MOVE, onPointerMove);
    input.on(Phaser.Input.Events.POINTER_UP, onPointerUp);
    input.on(Phaser.Input.Events.POINTER_WHEEL, onWheel);

    // While a pan is under way the pointer is dragging the world, not
    // pointing at it: skip Phaser's per-move hit test of every interactive
    // zone (and the over/out churn for each entity the finger crosses). The
    // release is hit-tested as usual (isDown is false by then).
    const hitTestPointer = input.hitTestPointer.bind(input);
    input.hitTestPointer = (pointer: Phaser.Input.Pointer) =>
      this.panArmed && pointer.isDown && !this.panSuspended
        ? []
        : hitTestPointer(pointer);

    const onUpdate = (_time: number, delta: number) => {
      this.tickZoom(delta);
      this.tickWheelPan(delta);
      this.tickGlide(delta);
      if (this.anchorsDirty) {
        this.anchorsDirty = false;
        this.anchors.reprojectAll();
      }
      this.pollHoverAfterMove();
    };
    this.scene.events.on(Phaser.Scenes.Events.UPDATE, onUpdate);

    // [ZoomProvider: window resize -> scale.start(1)] a resize or rotation
    // drops the zoom back to 1, keeping the middle of the view in place.
    let lastSize = {
      width: this.scene.scale.width,
      height: this.scene.scale.height,
    };
    const onResize = (gameSize: Phaser.Structs.Size) => {
      const resized =
        gameSize.width !== lastSize.width ||
        gameSize.height !== lastSize.height;
      lastSize = { width: gameSize.width, height: gameSize.height };
      if (resized && this.userZoom !== 1) {
        this.zoomTarget = undefined;
        this.zoomAnchor = undefined;
        this.userZoom = 1;
        sharedUserZoom = 1;
        this.applyZoom();
      }
      this.anchors.reprojectAll();
    };
    this.scene.scale.on(Phaser.Scale.Events.RESIZE, onResize);

    this.detachInput = () => {
      input.off(Phaser.Input.Events.POINTER_DOWN, onPointerDown);
      input.off(Phaser.Input.Events.POINTER_MOVE, onPointerMove);
      input.off(Phaser.Input.Events.POINTER_UP, onPointerUp);
      input.off(Phaser.Input.Events.POINTER_WHEEL, onWheel);
      input.hitTestPointer = hitTestPointer;
      this.scene.events.off(Phaser.Scenes.Events.UPDATE, onUpdate);
      this.scene.scale.off(Phaser.Scale.Events.RESIZE, onResize);
    };

    this.anchors.reprojectAll();
  }

  /**
   * A wheel step. macOS delivers a trackpad pinch as wheel + ctrlKey; a plain
   * wheel is the two-finger scroll, which the DOM farm treats as scrolling —
   * pan. [usePinch] only ctrl+wheel is a pinch; Cmd+wheel scrolls like any
   * wheel. `x`/`y` are the cursor in buffer px.
   */
  private applyWheel(
    rawDeltaX: number,
    rawDeltaY: number,
    ctrlKey: boolean,
    x: number,
    y: number,
    deltaMode: number,
  ) {
    // Phaser passes the raw deltas: lines (Firefox) and pages need converting
    // to CSS px, or a Firefox wheel notch moved the farm 3 px.
    const unit =
      deltaMode === 1
        ? WHEEL_LINE_CSS_PX
        : deltaMode === 2
          ? this.scene.cameras.main.height / DPR
          : 1;
    const deltaX = rawDeltaX * unit;
    const deltaY = rawDeltaY * unit;
    if (ctrlKey) {
      // Ease toward the target and keep the point under the cursor fixed:
      // a mouse wheel arrives in coarse notches, and one notch applied
      // directly jumped most of the zoom range about the screen centre.
      this.zoomTarget = Phaser.Math.Clamp(
        (this.zoomTarget ?? this.userZoom) *
          Math.exp(-deltaY * PINCH_ZOOM_SENSITIVITY),
        MIN_USER_ZOOM,
        MAX_USER_ZOOM,
      );
      this.pinZoom(x, y);
      this.stopGlide();
      this.onUserGesture?.();
      return;
    }
    if (this.panSuspended) return;
    this.stopGlide();
    this.onUserGesture?.();
    const camera = this.scene.cameras.main;
    // Wheel deltas are CSS px; camera maths are buffer px (CSS * DPR).
    const worldX = (deltaX * DPR) / camera.zoom;
    const worldY = (deltaY * DPR) / camera.zoom;
    const notch =
      Math.abs(deltaX) >= WHEEL_NOTCH_MIN_CSS_PX ||
      Math.abs(deltaY) >= WHEEL_NOTCH_MIN_CSS_PX;
    if (notch || this.wheelPanX !== 0 || this.wheelPanY !== 0) {
      // Queue behind any notch still easing, so steps never reorder.
      this.wheelPanX += worldX;
      this.wheelPanY += worldY;
      return;
    }
    camera.scrollX += worldX;
    camera.scrollY += worldY;
    this.anchorsDirty = true;
  }

  private stopWheelPan() {
    this.wheelPanX = 0;
    this.wheelPanY = 0;
  }

  /** Ease queued wheel-notch travel in (frame-rate independent). */
  private tickWheelPan(delta: number) {
    if (this.wheelPanX === 0 && this.wheelPanY === 0) return;
    if (this.panSuspended) {
      this.stopWheelPan();
      return;
    }
    const camera = this.scene.cameras.main;
    const share = 1 - Math.exp(-delta / WHEEL_EASE_MS);
    // Finish once less than a device pixel is left.
    const done = Math.hypot(this.wheelPanX, this.wheelPanY) * camera.zoom < 1;
    const stepX = done ? this.wheelPanX : this.wheelPanX * share;
    const stepY = done ? this.wheelPanY : this.wheelPanY * share;
    const targetX = camera.scrollX + stepX;
    const targetY = camera.scrollY + stepY;
    camera.scrollX = camera.clampX(targetX);
    camera.scrollY = camera.clampY(targetY);
    this.wheelPanX -= stepX;
    this.wheelPanY -= stepY;
    // Hitting the board edge drops the rest of that axis.
    if (done || camera.scrollX !== targetX) this.wheelPanX = 0;
    if (done || camera.scrollY !== targetY) this.wheelPanY = 0;
    this.anchorsDirty = true;
  }

  /**
   * Gestures that start on overlay DOM (stairs, discs, popovers) instead of
   * the canvas [Interior.tsx ScrollContainer: drag-scroll covers every
   * child]. Positions are CSS px relative to the canvas.
   */
  domWheel(event: WheelEvent, cssX: number, cssY: number) {
    if (event.ctrlKey) event.preventDefault();
    this.applyWheel(
      event.deltaX,
      event.deltaY,
      event.ctrlKey,
      cssX * DPR,
      cssY * DPR,
      event.deltaMode,
    );
  }

  /** Drag-pan by a CSS-px pointer delta. */
  domPan(dxCss: number, dyCss: number) {
    if (this.panSuspended) return;
    this.stopGlide();
    this.stopWheelPan();
    this.onUserGesture?.();
    const camera = this.scene.cameras.main;
    camera.scrollX -= (dxCss * DPR) / camera.zoom;
    camera.scrollY -= (dyCss * DPR) / camera.zoom;
    this.anchorsDirty = true;
  }

  /** A two-finger pinch: zoom relative to the zoom when it began. */
  domPinch(startZoom: number, ratio: number) {
    this.setUserZoom(startZoom * ratio);
  }

  /** Re-clamp the viewport when land expands (bounds grow with the board). */
  /**
   * Stop the renderer quantising the camera's position.
   *
   * With `roundPixels` on, Phaser's Camera.preRender FLOORS scrollX/Y to
   * whole world units every frame and writes the result back to the camera.
   * A world unit here is a source pixel — 5.25 device px at DPR 2 — so:
   *  - the view could only move in 2.6 CSS-px jumps; and
   *  - any movement of less than one source pixel per frame was either
   *    thrown away (toward +scroll: floor lands back where it started) or
   *    rounded up to a whole one (toward -scroll).
   * Measured: a slow drag left did not move the farm at all, the same drag
   * right moved it 2.6x too far, and every glide or eased pan stalled or
   * lurched as it slowed. This was the "doesn't feel smooth".
   *
   * Instead the camera keeps its true, fractional position, and only the
   * frame being drawn is snapped — to the DEVICE pixel grid, with
   * round-to-nearest. Art stays as crisp as before (its texels already
   * straddle device pixels at this fractional zoom) and motion resolves
   * 5x finer with no directional bias.
   */
  private keepTrueScroll() {
    const camera = this.scene.cameras.main;
    camera.roundPixels = false;
    const preRender = camera.preRender.bind(camera);
    camera.preRender = () => {
      const trueX = camera.scrollX;
      const trueY = camera.scrollY;
      const zoom = camera.zoom;
      camera.scrollX = Math.round(trueX * zoom) / zoom;
      camera.scrollY = Math.round(trueY * zoom) / zoom;
      preRender();
      // preRender wrote the (bounds-clamped) snapped value back; restore the
      // true position, clamped the same way.
      camera.scrollX = camera.useBounds ? camera.clampX(trueX) : trueX;
      camera.scrollY = camera.useBounds ? camera.clampY(trueY) : trueY;
    };
  }

  setExpansionCount(expansionCount: number) {
    const bounds =
      this.fixedView?.bounds ?? getGameboardWorldBounds(expansionCount);
    this.scene.cameras.main.setBounds(
      bounds.x,
      bounds.y,
      bounds.width,
      bounds.height,
    );
  }

  getUserZoom() {
    return this.userZoom;
  }

  setUserZoom(zoom: number) {
    // A direct set (pinch, restore) overrides any wheel ease in flight.
    this.zoomTarget = undefined;
    this.zoomAnchor = undefined;
    const clamped = Phaser.Math.Clamp(zoom, MIN_USER_ZOOM, MAX_USER_ZOOM);
    if (clamped === this.userZoom) return;
    this.userZoom = clamped;
    sharedUserZoom = clamped;
    this.applyZoom();
    this.anchors.reprojectAll();
    // Every zoom path is a user gesture (pinch, ctrl+wheel) — restore() sets
    // userZoom directly, so a mount never fires this.
    this.onUserGesture?.();
  }

  /** Persist viewport for the next farm mount (called on scene shutdown). */
  save() {
    // Interiors and fixed-view surfaces leave the saved view for the farm.
    if (this.fixedView || !this.persistView) return;
    const camera = this.scene.cameras?.main;
    if (!camera) return; // scene already shut down
    const saved: SavedCamera = {
      scrollX: camera.scrollX,
      scrollY: camera.scrollY,
      userZoom: this.userZoom,
    };
    try {
      sessionStorage.setItem(this.slot, JSON.stringify(saved));
    } catch {
      // Storage failures must never block navigation.
    }
  }

  destroy() {
    this.save();
    this.detachInput?.();
    this.detachInput = undefined;
  }

  /**
   * [useScrollIntoView(Section.GenesisBlock, "auto")] snap the land base to
   * the middle of the view, as after an island upgrade.
   */
  centreOnLandBase() {
    const camera = this.scene.cameras?.main;
    if (!camera) return; // scene already shut down
    this.stopGlide();
    this.stopWheelPan();
    camera.centerOn(0, 0);
  }

  /**
   * Put a world point at the viewport's top-left, as far as the bounds allow.
   * Zoom scales about the camera midpoint (see projectWorldRect), so the
   * visible left edge is scroll + width / 2 - width / (2 * zoom).
   */
  private openAt(point: { x: number; y: number }) {
    const camera = this.scene.cameras.main;
    const scrollX = point.x - camera.width / 2 + camera.width / camera.zoom / 2;
    const scrollY =
      point.y - camera.height / 2 + camera.height / camera.zoom / 2;
    camera.setScroll(camera.clampX(scrollX), camera.clampY(scrollY));
  }

  private restore(): boolean {
    try {
      const raw = sessionStorage.getItem(this.slot);
      if (!raw) return false;
      sessionStorage.removeItem(this.slot);

      const saved = JSON.parse(raw) as SavedCamera;
      // The zoom is the one shared by every surface [ZoomContext]; only the
      // scroll position is per farm [islandScroll.ts].
      this.applyZoom();
      this.scene.cameras.main.setScroll(saved.scrollX, saved.scrollY);
      return true;
    } catch {
      try {
        sessionStorage.removeItem(this.slot);
      } catch {
        // ignore
      }
      return false;
    }
  }

  private isVisiting(): boolean {
    return !!(this.scene as { visitingActive?: boolean }).visitingActive;
  }

  /** The farm being visited, or undefined on the player's own farm. */
  private visitedFarmId(): number | undefined {
    if (!this.isVisiting()) return undefined;
    const bridge = (
      this.scene as {
        bridge?: {
          select<T>(selector: (state: MachineState) => T): T;
        };
      }
    ).bridge;
    return bridge?.select((state) => state.context.farmId);
  }

  /** A glide, a centre-on-node ease or an eased zoom is in progress. */
  isMoving(): boolean {
    return (
      this.glideVx !== 0 ||
      this.glideVy !== 0 ||
      this.panTween !== undefined ||
      this.zoomTarget !== undefined ||
      this.wheelPanX !== 0 ||
      this.wheelPanY !== 0
    );
  }

  private stopGlide() {
    this.glideVx = 0;
    this.glideVy = 0;
    this.panTween = undefined;
  }

  /**
   * True while the press in progress has turned into a pan. Entity clicks
   * read it on release: a drag that wanders back near where it started is
   * still a pan, not a tap [drag-scroll suppresses the click once moved].
   */
  get isPanning() {
    return (
      this.panArmed ||
      this.pressCaughtGlide ||
      this.pressMultiTouch ||
      this.pressClaimed
    );
  }

  /**
   * Forget the press in progress. Its release may never arrive (a modal or
   * a route took the input mid-press), and a flag left set reads as a pan
   * forever: every tap is rejected while scrolling still works.
   */
  resetPress() {
    this.panArmed = false;
    this.pressCaughtGlide = false;
    this.pressMultiTouch = false;
    this.pressClaimed = false;
  }

  /** A second pointer joined the press in progress (pinch / two-finger). */
  private pressMultiTouch = false;

  /** The press in progress landed on a moving glide and stopped it. */
  private pressCaughtGlide = false;

  /**
   * Smoothly centre the camera on a world rect (a clicked SFT, so its
   * popover opens in the middle of the view). Any touch or wheel cancels it,
   * same as a glide.
   */
  panToWorldRect(world: WorldRect) {
    const camera = this.scene.cameras.main;
    this.stopGlide();
    this.stopWheelPan();
    this.panTween = {
      fromX: camera.scrollX,
      fromY: camera.scrollY,
      // Phaser convention (see projectWorldRect): the camera's world
      // midpoint is scroll + width/2 — zoom scales around it, so the /zoom
      // does NOT belong here. Centre the rect by putting its midpoint there.
      toX: camera.clampX(world.x + world.width / 2 - camera.width / 2),
      toY: camera.clampY(world.y + world.height / 2 - camera.height / 2),
      elapsed: 0,
    };
  }

  /** Convert the release gesture's recent travel into a glide velocity. */
  private startGlide(
    samples: PanSample[],
    caught?: { vx: number; vy: number },
  ) {
    if (samples.length < 2) return;
    const first = samples[0];
    const last = samples[samples.length - 1];
    const dt = last.time - first.time;
    if (dt <= 0) return;

    const zoom = this.scene.cameras.main.zoom;
    // Drag moves scroll by -delta/zoom, so the glide continues at the same
    // rate in the same direction (buffer px/ms -> world px/ms).
    let vx = -(last.x - first.x) / dt / zoom;
    let vy = -(last.y - first.y) / dt / zoom;

    let speed = Math.hypot(vx, vy);
    if (speed < GLIDE_MIN_SPEED) return;

    // The time constant follows the flick's own speed, before any boost:
    // a gentle swipe after a fast glide stays a gentle swipe.
    const cssPerWorld = zoom / DPR;
    const t = Phaser.Math.Clamp(
      (speed * cssPerWorld - GLIDE_SLOW_SPEED_CSS) /
        (GLIDE_FAST_SPEED_CSS - GLIDE_SLOW_SPEED_CSS),
      0,
      1,
    );
    const tau = GLIDE_TAU_MIN_MS + (GLIDE_TAU_MAX_MS - GLIDE_TAU_MIN_MS) * t;

    if (caught) {
      const caughtSpeed = Math.hypot(caught.vx, caught.vy);
      const cos =
        caughtSpeed > 0
          ? (vx * caught.vx + vy * caught.vy) / (speed * caughtSpeed)
          : 0;
      if (cos >= GLIDE_BOOST_MIN_COS) {
        vx += caught.vx;
        vy += caught.vy;
        speed = Math.hypot(vx, vy);
      }
    }

    const maxSpeed = GLIDE_MAX_SPEED_CSS / cssPerWorld;
    if (speed > maxSpeed) {
      vx *= maxSpeed / speed;
      vy *= maxSpeed / speed;
    }
    this.glideVx = vx;
    this.glideVy = vy;
    this.glideDecay = Math.exp(-1 / tau);
  }

  /** Advance the momentum glide each frame; friction decays it to rest. */
  private tickGlide(delta: number) {
    if (this.panTween) {
      this.tickPanTween(delta);
      return;
    }
    if (this.glideVx === 0 && this.glideVy === 0) return;
    if (this.panSuspended) {
      this.stopGlide();
      return;
    }

    const camera = this.scene.cameras.main;
    // clampX/clampY apply the same bounds the render pass would; zeroing the
    // clamped axis stops an invisible glide "past" the board edge.
    const targetX = camera.scrollX + this.glideVx * delta;
    const targetY = camera.scrollY + this.glideVy * delta;
    const clampedX = camera.clampX(targetX);
    const clampedY = camera.clampY(targetY);
    camera.scrollX = clampedX;
    camera.scrollY = clampedY;
    if (clampedX !== targetX) this.glideVx = 0;
    if (clampedY !== targetY) this.glideVy = 0;

    const decay = Math.pow(this.glideDecay, delta);
    this.glideVx *= decay;
    this.glideVy *= decay;
    if (Math.hypot(this.glideVx, this.glideVy) < GLIDE_MIN_SPEED) {
      this.stopGlide();
    }

    this.anchors.reprojectAll();
  }

  /** Ease the centre-on-node pan (easeOutCubic, like the DOM's smooth scroll). */
  private tickPanTween(delta: number) {
    const tween = this.panTween;
    if (!tween) return;
    tween.elapsed = Math.min(tween.elapsed + delta, CENTER_PAN_MS);
    const t = tween.elapsed / CENTER_PAN_MS;
    const eased = 1 - Math.pow(1 - t, 3);

    const camera = this.scene.cameras.main;
    camera.scrollX = tween.fromX + (tween.toX - tween.fromX) * eased;
    camera.scrollY = tween.fromY + (tween.toY - tween.fromY) * eased;
    if (tween.elapsed >= CENTER_PAN_MS) this.panTween = undefined;

    this.anchors.reprojectAll();
  }

  /**
   * Pin the world point under a screen position for the zoom in flight. The
   * world point is captured ONCE per gesture, not re-derived each frame, so
   * no per-frame rounding or clamping can walk it away.
   */
  private pinZoom(x: number, y: number) {
    const pinned = this.zoomAnchor;
    if (pinned && Math.abs(pinned.x - x) < 2 && Math.abs(pinned.y - y) < 2) {
      return;
    }
    const camera = this.scene.cameras.main;
    this.zoomAnchor = {
      x,
      y,
      worldX:
        camera.scrollX +
        camera.width / 2 +
        (x - camera.width / 2) / camera.zoom,
      worldY:
        camera.scrollY +
        camera.height / 2 +
        (y - camera.height / 2) / camera.zoom,
    };
  }

  /**
   * Step the eased wheel zoom. Exponential approach (frame-rate independent)
   * with a short time constant, so a trackpad pinch still tracks the fingers
   * while a wheel notch glides.
   */
  private tickZoom(delta: number) {
    if (this.zoomTarget === undefined) return;
    const remaining = this.zoomTarget - this.userZoom;
    const next =
      Math.abs(remaining) < 0.002
        ? this.zoomTarget
        : this.userZoom + remaining * (1 - Math.exp(-delta / ZOOM_EASE_MS));
    if (next === this.zoomTarget) this.zoomTarget = undefined;

    this.userZoom = next;
    sharedUserZoom = next;
    this.applyZoom();

    const camera = this.scene.cameras.main;
    const anchor = this.zoomAnchor;
    if (anchor) {
      // Zoom is applied about the camera midpoint:
      //   world = midpoint + (screen - viewport / 2) / zoom
      // so place the midpoint where the pinned world point lands back
      // under the anchor.
      camera.scrollX = camera.clampX(
        anchor.worldX -
          (anchor.x - camera.width / 2) / camera.zoom -
          camera.width / 2,
      );
      camera.scrollY = camera.clampY(
        anchor.worldY -
          (anchor.y - camera.height / 2) / camera.zoom -
          camera.height / 2,
      );
    }
    if (this.zoomTarget === undefined) this.zoomAnchor = undefined;
    this.anchors.reprojectAll();
  }

  /**
   * The DOM re-hit-tests the cursor after the page scrolls under it, so a
   * hover follows a wheel pan, a glide or a zoom. Phaser only hit-tests on
   * pointer events: after the camera moves under a still mouse, poll once.
   * Touch pointers have no hover to refresh.
   */
  private pollHoverAfterMove() {
    const camera = this.scene.cameras.main;
    const view = this.lastView;
    const moved =
      view.x !== camera.scrollX ||
      view.y !== camera.scrollY ||
      view.zoom !== camera.zoom;
    view.x = camera.scrollX;
    view.y = camera.scrollY;
    view.zoom = camera.zoom;
    const input = this.scene.input;
    const mouse = input.mousePointer;
    const poll =
      moved &&
      !!mouse &&
      input.activePointer === mouse &&
      !mouse.isDown &&
      input.manager.isOver;
    // Polled in the next step's preUpdate; -1 is Phaser's poll-on-move.
    input.pollRate = poll ? 0 : -1;
  }

  private applyZoom() {
    this.scene.cameras.main.setZoom(DPR * PIXEL_SCALE * this.userZoom);
  }

  private activePointers(): [
    Phaser.Input.Pointer | undefined,
    Phaser.Input.Pointer | undefined,
  ] {
    const down = [this.scene.input.pointer1, this.scene.input.pointer2].filter(
      (pointer): pointer is Phaser.Input.Pointer => !!pointer?.isDown,
    );
    return [down[0], down[1]];
  }

  /**
   * World rect (source px) -> screen rect in CSS px relative to the canvas.
   * camera.width/zoom/scroll are all in BUFFER pixels; the canvas is
   * CSS-squeezed by 1/DPR, so the final divide converts buffer px -> CSS px.
   *
   * Derived from scroll + zoom directly, NOT camera.worldView — worldView only
   * refreshes during render, so it's stale in the same tick as a centerOn or
   * setZoom. Zoom is applied around the camera's midpoint:
   * screen = (world - midpoint) * zoom + viewportSize / 2.
   */
  private projectWorldRect(world: WorldRect): ScreenRect {
    const camera = this.scene.cameras.main;
    const midX = camera.scrollX + camera.width / 2;
    const midY = camera.scrollY + camera.height / 2;

    const bufferLeft = (world.x - midX) * camera.zoom + camera.width / 2;
    const bufferTop = (world.y - midY) * camera.zoom + camera.height / 2;
    const bufferWidth = world.width * camera.zoom;
    const bufferHeight = world.height * camera.zoom;

    const visible =
      bufferLeft + bufferWidth >= 0 &&
      bufferLeft <= camera.width &&
      bufferTop + bufferHeight >= 0 &&
      bufferTop <= camera.height;

    return {
      left: bufferLeft / DPR,
      top: bufferTop / DPR,
      width: bufferWidth / DPR,
      height: bufferHeight / DPR,
      visible,
    };
  }
}
