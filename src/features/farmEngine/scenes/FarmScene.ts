import Phaser from "phaser";
import { setClearColor } from "../core/clearColor";
import type { MachineState } from "features/game/lib/gameMachine";
import type { GameBridge } from "../bridge/GameBridge";
import type { Unsubscribe } from "../bridge/subscriptions";
import {
  FarmCameraController,
  PET_HOUSE_CAMERA_VIEW,
  ROOM_CAMERA_VIEW,
  farmOpeningCentre,
} from "../core/camera";
import { YieldEventFloats } from "../components/YieldEventFloats";
import { FarmClock } from "../core/clock";
import type { EntityRenderer } from "../entities/EntityRenderer";
import {
  ISLAND_ELEMENT_RENDERERS,
  RENDERERS,
  type RendererFactory,
} from "../entities/registry";
import type { FarmSurface } from "../core/surface";
import { LandscapingController } from "../landscaping/LandscapingController";
import { DebugGrid } from "../dev/DebugGrid";
import { CAVE_CAMERA_VIEW } from "../entities/cave/caveGeometry";
import { StressBumpkins } from "../dev/StressBumpkins";
import { installCameraCulling } from "../core/culling";
import { VISITING_CHANGED } from "../core/clickable";
import { ACTIVE_HOLD_MS } from "../core/framePacer";
import { devHooksEnabled } from "../core/engineHost";
import { EventBannerController } from "../eventBanners/EventBannerController";

/**
 * The farm scene is a thin conductor: it owns the camera, the clock, and the
 * lifecycle of every renderer in the registry — and nothing else. Layers
 * (ocean, land base, dirt, clouds) join in Phase 1; entity renderers register
 * themselves via entities/registry.ts from Phase 2 on.
 */

const _expansionCount = (state: MachineState) =>
  state.context.state.inventory["Basic Land"]?.toNumber() ?? 3;

function reportFailure(what: string, error: unknown) {
  // eslint-disable-next-line no-console
  console.error(`[farmEngine] ${what}`, error);
}

/**
 * What the camera clears to before this surface's own art has painted.
 *
 * The farm shows ocean, so the ocean tone is the right placeholder there.
 * Interiors show none, and using the ocean tone for them meant every hop
 * between the farm and an animal house flashed light blue: the engine tears
 * the game down and rebuilds it on a surface change, and the boot cover
 * doesn't re-arm for an already-loaded session, so that raw clear colour is
 * briefly all there is. Interiors clear to the boot cover's own tone
 * [FarmLoading] instead, which leaves nothing visible to flash.
 */
const CLEAR_COLOR: Partial<Record<FarmSurface, string>> = {
  farm: "#63b0cd",
};
const INTERIOR_CLEAR_COLOR = "#0e4a6d";

/**
 * The tone a surface fades in from and out to — the boot cover's own colour
 * [FarmLoading], so a cold boot, a warm hop and the cover lifting all read as
 * one continuous dissolve.
 */
export const VEIL_COLOR = 0x0e4a6d;
const VEIL_RGB = [
  (VEIL_COLOR >> 16) & 0xff,
  (VEIL_COLOR >> 8) & 0xff,
  VEIL_COLOR & 0xff,
] as const;

/** Cold boot: dissolve from the veil into the surface once it is ready. */
export const REVEAL_MS = 220;

/**
 * The surface is revealed as soon as its GROUND is drawn (the renderers
 * flagged `gatesReveal`: ocean, land, dirt, the room backdrop), not when
 * everything on it has loaded. Whatever is still on its way fades in as it
 * arrives [fadeArrivals].
 *
 * Waiting for every renderer made the cover's length the slowest file's:
 * a real farm pulls pet, bud and collectible art from several CDNs, and
 * one slow host held the whole screen for seconds over a world that was
 * 95% drawn.
 */

/**
 * After the ground is in, wait this long for the rest. On a warm cache
 * everything lands inside it and the farm appears complete in one dissolve;
 * past it, the reveal goes ahead without the stragglers.
 */
const REVEAL_GRACE_MS = 300;
/** If even the ground hasn't arrived by now, reveal regardless. */
const REVEAL_CAP_MS = 5000;
/** Fade for objects that arrive after the reveal. */
const ARRIVAL_FADE_MS = 200;
/** Stop fading arrivals after this long, whatever is still outstanding. */
const ARRIVAL_WINDOW_MS = 20000;

export class FarmScene extends Phaser.Scene {
  readonly farmCamera: FarmCameraController;
  private yieldEventFloats?: YieldEventFloats;
  /** Half-second phase: the renderers' own 1s passes are spread from 0 up. */
  readonly clock = new FarmClock(500);

  private renderers: EntityRenderer<unknown>[] = [];
  /** Island renderers torn down while the game is PAUSEd, by slot. */
  private pausedSlots = new Map<number, RendererFactory>();
  /** Renderers whose per-frame work has thrown (logged once each). */
  private failedRenderers = new WeakSet<EntityRenderer<unknown>>();
  private subscriptions: Unsubscribe[] = [];
  private debugGrid: DebugGrid | undefined;
  private stressBumpkins: StressBumpkins | undefined;
  private landscaping: LandscapingController | undefined;
  private eventBanners: EventBannerController | undefined;

  /** True while the game machine is in the landscaping state (edit mode). */
  landscapingActive = false;

  /** True while visiting another farm [useVisiting: visitorId set]. */
  visitingActive = false;

  /**
   * The machine now holds a different farm than this scene was built for
   * (END_VISIT back to the own farm). React swaps this surface out in the
   * same commit [Game.tsx route fork]; until then renderers keep the farm
   * they drew instead of rebuilding the other one for a frame.
   */
  farmSwapped = false;

  /**
   * Which placement surface this scene renders. Renderers read it to pick
   * their slice (`game.collectibles` vs `game.home.collectibles`, ...) and
   * landscaping sends it as the `location` on its events.
   */
  readonly location: FarmSurface;
  private readonly rendererSet: Record<string, RendererFactory>;

  /**
   * A hop from a surface still on screen [FarmPhaser holdScene]: this scene
   * builds hidden (camera off, no veil) and appears in one frame once ready,
   * calling `onHandoff` in that same frame so the old surface goes with it.
   * Like the DOM routes, the player keeps seeing where they were until the
   * new place is drawn: no blank frame, no dissolve.
   */
  private readonly handoff: boolean;
  onHandoff: (() => void) | undefined;
  private clearColor = INTERIOR_CLEAR_COLOR;

  /**
   * Resolves when the surface is revealed: every renderer's first sync has
   * settled (or the cap ran out) and the camera has begun dissolving in.
   */
  readonly revealed: Promise<void>;
  private resolveRevealed!: () => void;
  /** Resolves once the reveal's camera dissolve has finished (or on dispose). */
  readonly settled: Promise<void>;
  private resolveSettled!: () => void;
  private stopArrivals: (() => void) | undefined;
  private created = false;
  private tornDown = false;
  private leaving = false;
  private isRevealed = false;
  /** Last game-state or UI-pref change, for the frame pacer. */
  private lastChangeAt = 0;

  constructor(
    public readonly bridge: GameBridge,
    options: {
      key?: string;
      location?: FarmSurface;
      renderers?: Record<string, RendererFactory>;
      handoff?: boolean;
    } = {},
  ) {
    super({ key: options.key ?? "farm" });
    this.location = options.location ?? "farm";
    this.handoff = !!options.handoff;
    this.rendererSet = options.renderers ?? RENDERERS;
    this.farmCamera = new FarmCameraController(this, bridge.anchors);
    this.revealed = new Promise((resolve) => (this.resolveRevealed = resolve));
    this.settled = new Promise((resolve) => (this.resolveSettled = resolve));
  }

  create() {
    this.created = true;
    // Whatever fails while building, the surface still reveals (with what
    // did build) and the boot cover lifts — never a cover stuck up forever.
    try {
      this.build();
    } catch (error) {
      reportFailure(`scene create failed (${this.location})`, error);
    }
    // Fallbacks only — the mount calls dispose() before stopping the scene.
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => this.dispose());
    this.events.once(Phaser.Scenes.Events.DESTROY, () => this.dispose());

    void this.revealWhenReady();
  }

  private build() {
    performance.mark(`farm:scene-create:${this.location}`);
    this.clearColor = CLEAR_COLOR[this.location] ?? INTERIOR_CLEAR_COLOR;
    if (this.handoff) {
      // Built out of sight while the previous surface stays on screen. The
      // clear colour is the game's, so it changes only at the handoff.
      this.cameras.main.setVisible(false);
    } else {
      setClearColor(this, this.clearColor);
      // Cold boot: start fully veiled (under the boot cover); renderers fill
      // the surface in behind it, so the player never watches the world
      // assemble group by group.
      this.cameras.main.fadeOut(1, ...VEIL_RGB);
    }
    // Deaf while veiled: a warm hop's taps must not reach a world the player
    // can't see yet [the DOM route only mounted once it rendered].
    this.input.enabled = false;
    // Draw only what the camera can see [core/culling.ts].
    installCameraCulling(this);

    this.visitingActive = this.bridge.select(
      (state) => state.context.visitorId !== undefined,
    );
    const farmOf = (state: MachineState) =>
      `${state.context.visitorId ?? ""}:${state.context.farmId}`;
    const builtFor = this.bridge.select(farmOf);
    this.subscriptions.push(
      this.bridge.subscribe(farmOf, (farm) => {
        this.farmSwapped = farm !== builtFor;
      }),
    );
    this.subscriptions.push(
      this.bridge.subscribe(
        (state) => state.context.visitorId !== undefined,
        (visiting) => {
          this.visitingActive = visiting;
          this.events.emit(VISITING_CHANGED, visiting);
        },
      ),
    );

    // Whatever a change sets off (sprite swaps, floats, juice) plays at full
    // rate: the pacer only drops to its idle rate once things are quiet.
    const noteChange = () => (this.lastChangeAt = performance.now());
    this.subscriptions.push(
      this.bridge.subscribe((state) => state, noteChange),
      this.bridge.ui.subscribe(noteChange),
    );

    // Standard "+N with icon" for claims dispatched from anywhere — a
    // renderer click or a React modal that closes right after.
    this.yieldEventFloats = new YieldEventFloats(this, this.bridge);

    this.farmCamera.attach(
      this.bridge.select(_expansionCount),
      // [Cave.tsx] the cave has its own board and opens on its ladder.
      this.location === "cave"
        ? CAVE_CAMERA_VIEW
        : this.location === "farm"
          ? undefined
          : this.location === "petHouse"
            ? PET_HOUSE_CAMERA_VIEW
            : ROOM_CAMERA_VIEW,
      this.location === "farm",
      farmOpeningCentre(
        this.bridge.select((state) => state.context.state.season.season),
      ),
    );
    // The SFT popover is NOT dismissed by pans or zooms here: like the DOM's
    // Headless UI popover it follows its node and closes on an outside
    // click/touchend [SftPopoverUI.tsx].
    this.subscriptions.push(
      this.bridge.subscribe(_expansionCount, (count) =>
        this.farmCamera.setExpansionCount(count),
      ),
      // [IslandUpgrader.tsx onUpgrade] recentre on the new island. Next tick,
      // once the new expansion count has reset the camera bounds.
      this.bridge.onGameEvent((event) => {
        if (event.type !== "farm.upgraded" || this.location !== "farm") return;
        setTimeout(() => this.farmCamera.centreOnLandBase(), 0);
      }),
    );

    // One renderer failing to build takes out only itself, like a component
    // under an error boundary — never scene creation, which would leave the
    // boot cover up for good.
    const mountRenderer = (name: string, factory: RendererFactory) => {
      try {
        const renderer = factory(this, this.bridge);
        renderer.mount();
        return renderer;
      } catch (error) {
        reportFailure(`renderer ${name} failed to mount`, error);
        return undefined;
      }
    };
    // The mounted renderers' entries, slot for slot.
    const entries: [string, RendererFactory][] = [];
    this.renderers = Object.entries(this.rendererSet).flatMap(
      ([name, factory]) => {
        const renderer = mountRenderer(name, factory);
        if (!renderer) return [];
        entries.push([name, factory]);
        return [renderer];
      },
    );

    // [Land.tsx] `{!paused && islandElements}`: PAUSE (the island upgrade)
    // unmounts the island's entities and PLAY mounts them afresh on the
    // upgraded farm, so nothing from the old layout lingers.
    if (this.rendererSet === RENDERERS) {
      const _paused = (state: MachineState) => !!state.context.paused;
      const onPaused = (paused: boolean) => {
        entries.forEach(([key, factory], slot) => {
          if (!ISLAND_ELEMENT_RENDERERS.has(key)) return;
          if (paused && !this.pausedSlots.has(slot)) {
            this.renderers[slot].destroy();
            this.pausedSlots.set(slot, factory);
          } else if (!paused && this.pausedSlots.has(slot)) {
            const renderer = mountRenderer(key, factory);
            // A renderer that fails to come back stays out, as if paused.
            if (!renderer) return;
            this.pausedSlots.delete(slot);
            this.renderers[slot] = renderer;
          }
        });
      };
      if (this.bridge.select(_paused)) onPaused(true);
      this.subscriptions.push(this.bridge.subscribe(_paused, onPaused));
    }

    try {
      this.landscaping = new LandscapingController(this, this.bridge);
      this.landscaping.mount();
    } catch (error) {
      reportFailure("landscaping failed to mount", error);
    }

    this.eventBanners = new EventBannerController({
      game: this.game,
      getState: () => this.bridge.select((state) => state),
      isShown: () =>
        this.shown && !this.leaving && !this.bridge.modalOpen.get(),
      showAnimations: () => this.bridge.ui.get().showAnimations,
    });

    // Dev-only harness switches; storage can throw (sandboxed iframes,
    // blocked webview storage), and that must not stop the reveal.
    if (import.meta.env.DEV || devHooksEnabled()) {
      try {
        if (localStorage.getItem("phaserFarm.debug")) {
          this.debugGrid = new DebugGrid(this);
        }
        if (localStorage.getItem("phaserFarm.dev.stress")) {
          this.stressBumpkins = new StressBumpkins(this);
          void this.stressBumpkins.create();
        }
      } catch {
        // no dev overlays
      }
    }
  }

  private async revealWhenReady() {
    if (import.meta.env.DEV) {
      // Per-renderer boot timeline: `performance.getEntriesByType("mark")`.
      this.renderers.forEach((renderer) =>
        renderer.firstSync.then(() =>
          performance.mark(`farm:first-sync:${renderer.constructor.name}`),
        ),
      );
    }
    const everything = Promise.all(
      this.renderers.map((renderer) => renderer.firstSync),
    );
    // Renderers that must be in before the surface is shown; if a surface
    // flags none, everything gates.
    const flagged = this.renderers.filter((renderer) => renderer.gatesReveal);
    const gates = flagged.length ? flagged : this.renderers;

    let allSettled = false;
    let groundAt: number | undefined;
    let gatesLeft = gates.length;
    let timer: ReturnType<typeof setTimeout> | undefined;
    await new Promise<void>((resolve) => {
      const startedAt = performance.now();
      const check = () => {
        const now = performance.now();
        if (
          this.tornDown ||
          allSettled ||
          (groundAt !== undefined && now - groundAt >= REVEAL_GRACE_MS) ||
          now - startedAt >= REVEAL_CAP_MS
        ) {
          resolve();
        }
      };
      gates.forEach((renderer) =>
        renderer.firstSync.then(() => {
          gatesLeft -= 1;
          if (gatesLeft === 0) {
            groundAt = performance.now();
            performance.mark(`farm:ground-ready:${this.location}`);
          }
          check();
        }),
      );
      void everything.then(() => {
        allSettled = true;
        check();
      });
      // Wall clock, not the scene clock: Phaser caps each frame's delta, so
      // under exactly the load this guards against scene time runs slow.
      timer = setInterval(check, 50);
      check();
    });
    clearInterval(timer);
    if (this.tornDown) return;
    performance.mark(`farm:scene-ready:${this.location}`);
    // One frame for the objects just created to reach the display list and
    // their textures the GPU, so the dissolve starts on a settled frame.
    this.events.once(Phaser.Scenes.Events.POST_UPDATE, () => {
      if (this.tornDown || this.leaving) return;
      if (this.handoff) {
        // Swap in this frame: show this surface and hide the old one before
        // the render that follows this update.
        setClearColor(this, this.clearColor);
        this.cameras.main.setVisible(true);
        this.onHandoff?.();
        this.onHandoff = undefined;
        this.input.enabled = true;
        this.isRevealed = true;
        this.resolveRevealed();
        this.resolveSettled();
        if (!allSettled) this.fadeArrivals(everything);
        return;
      }
      this.cameras.main.once(
        Phaser.Cameras.Scene2D.Events.FADE_IN_COMPLETE,
        () => {
          // A completed fade still draws its full-screen rect (at alpha 0)
          // every frame until reset.
          this.cameras.main.fadeEffect.reset();
          this.resolveSettled();
        },
      );
      // fadeIn is a no-op while another fade runs, and then never completes.
      this.time.delayedCall(REVEAL_MS * 2, () => this.resolveSettled());
      this.cameras.main.fadeIn(REVEAL_MS, ...VEIL_RGB);
      this.input.enabled = true;
      this.isRevealed = true;
      this.resolveRevealed();
      if (!allSettled) this.fadeArrivals(everything);
    });
  }

  /**
   * Until the remaining first syncs settle, ease in whatever gets added to
   * the scene instead of letting it pop onto a world already in view.
   *
   * Each new top-level object fades from 0 to the alpha its renderer gave
   * it. The alpha is read at pre-render — after the renderer has finished
   * setting the object up this tick — so a deliberately dimmed object (a
   * building under construction) lands at its own alpha, not at 1.
   */
  private fadeArrivals(everything: Promise<unknown>) {
    type Fadeable = Phaser.GameObjects.GameObject & {
      alpha: number;
      visible: boolean;
      setAlpha(alpha: number): unknown;
    };
    const arrived: Phaser.GameObjects.GameObject[] = [];
    const onAdded = (object: Phaser.GameObjects.GameObject) => {
      arrived.push(object);
    };
    const flush = () => {
      for (const object of arrived.splice(0)) {
        const candidate = object as Partial<Fadeable> &
          Phaser.GameObjects.GameObject;
        if (
          !candidate.active ||
          candidate.parentContainer ||
          candidate.type === "Zone" ||
          typeof candidate.setAlpha !== "function" ||
          !candidate.visible ||
          !candidate.alpha
        ) {
          continue;
        }
        const target = candidate.alpha;
        candidate.setAlpha(0);
        this.tweens.add({
          targets: candidate,
          alpha: target,
          duration: ARRIVAL_FADE_MS,
          ease: "Sine.easeOut",
        });
      }
    };
    this.events.on(Phaser.Scenes.Events.ADDED_TO_SCENE, onAdded);
    this.events.on(Phaser.Scenes.Events.PRE_RENDER, flush);

    let stopped = false;
    const stop = () => {
      if (stopped) return;
      stopped = true;
      clearTimeout(windowTimer);
      this.events.off(Phaser.Scenes.Events.ADDED_TO_SCENE, onAdded);
      this.events.off(Phaser.Scenes.Events.PRE_RENDER, flush);
      performance.mark(`farm:arrivals-done:${this.location}`);
    };
    const windowTimer = setTimeout(stop, ARRIVAL_WINDOW_MS);
    void everything.then(stop);
    this.stopArrivals = stop;
  }

  /**
   * Run `then` (a route change to another surface) at once. This surface
   * stays on screen, deaf, until the next one has drawn and takes over
   * [FarmPhaser holdScene] — the DOM routes had no exit animation either.
   */
  leave(then: () => void) {
    if (!this.leaving && !this.tornDown && this.created) {
      this.leaving = true;
      this.input.enabled = false;
      this.eventBanners?.stop();
    }
    then();
  }

  /** Whether the surface has been shown (its reveal or handoff has run). */
  get shown(): boolean {
    return this.isRevealed;
  }

  /**
   * Whether this scene needs every frame right now [core/framePacer.ts].
   * Input is covered by the pacer itself; this is what moves without it.
   */
  isBusy(): boolean {
    if (!this.created || this.tornDown) return false;
    // Boot, the reveal dissolve and the leave fade run at full rate.
    if (!this.isRevealed || this.leaving) return true;
    if (this.cameras.main.fadeEffect.isRunning) return true;
    if (this.farmCamera.isMoving()) return true;
    if (this.eventBanners?.playing) return true;
    return performance.now() - this.lastChangeAt < ACTIVE_HOLD_MS;
  }

  /** A glide, eased pan or eased zoom: the pacer steps every display frame. */
  isCameraMoving(): boolean {
    if (!this.created || this.tornDown) return false;
    return this.farmCamera.isMoving();
  }

  update(time: number, delta: number) {
    this.clock.tick(delta);
    this.eventBanners?.update(delta);
    this.renderers.forEach((renderer, slot) => {
      if (this.pausedSlots.has(slot)) return;
      // A throw here would stop the frame for every renderer after it, every
      // frame: contain it to the one renderer.
      try {
        renderer.flushDeferred(time);
        renderer.update(time, delta);
      } catch (error) {
        if (!this.failedRenderers.has(renderer)) {
          this.failedRenderers.add(renderer);
          reportFailure(`${renderer.constructor.name} update failed`, error);
        }
      }
    });
  }

  /**
   * Tear down everything the scene owns. Called by the mount BEFORE the
   * scene is stopped: Phaser's own plugins listen to SHUTDOWN first (they
   * registered at boot), so by the time a SHUTDOWN handler of ours ran the
   * camera would already be gone and its position could not be saved.
   */
  dispose() {
    if (this.tornDown) return;
    this.tornDown = true;
    // Anything still awaiting the reveal (the boot cover) must not hang.
    this.resolveRevealed();
    this.resolveSettled();
    this.stopArrivals?.();
    // Stopped before create ran (unmounted mid-boot): nothing was built, and
    // saving the untouched camera would overwrite the player's real position.
    if (!this.created) return;
    this.landscaping?.destroy();
    this.landscaping = undefined;
    this.eventBanners?.destroy();
    this.eventBanners = undefined;
    this.renderers.forEach((renderer, slot) => {
      if (!this.pausedSlots.has(slot)) renderer.destroy();
    });
    this.renderers = [];
    this.pausedSlots.clear();
    this.subscriptions.forEach((unsubscribe) => unsubscribe());
    this.subscriptions = [];
    this.debugGrid?.destroy();
    this.debugGrid = undefined;
    this.stressBumpkins?.destroy();
    this.stressBumpkins = undefined;
    this.clock.dispose();
    this.yieldEventFloats?.destroy();
    this.yieldEventFloats = undefined;
    this.farmCamera.destroy();
  }
}
