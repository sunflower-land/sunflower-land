import Phaser from "phaser";
import { DPR, GPU_ACCELERATION, IS_COARSE_POINTER } from "./rendering";
import { openModals } from "components/ui/openModals";
import { installTouchCompatMouse } from "./touchCompat";
import { installPenInput } from "./penInput";
import {
  BATTERY_POWER,
  installFramePacer,
  LOW_POWER,
  MODAL_STEP_MS,
  NORMAL_POWER,
  SOFTWARE_POWER,
  type ActivitySource,
  type FramePacer,
} from "./framePacer";
import { trimUnusedRenderTargets } from "./renderTargets";
import {
  registerEngineDiagnostics,
  trackSessionHealth,
} from "lib/utils/renderDiagnostics";
import { getGpuAccelerationSetting } from "features/farming/hud/lib/gpuAcceleration";

/**
 * One Phaser.Game for the whole farm session.
 *
 * Each surface (the island, the home, the barn...) is its own scene, but they
 * all run inside the same game: the WebGL context, the compiled pipelines and
 * — above all — the texture cache outlive a hop between them.
 *
 * The first version built a new Phaser.Game per surface. Walking into the
 * home and back out threw away every texture and asked for all ~320 of the
 * farm's files again (cached, but each one still a request, a decode, a GPU
 * upload and, for sheets, a re-extrusion): 0.5–0.9s of 100ms frames on a
 * desktop, every single time. With one game a surface the player has already
 * seen costs nothing to return to.
 */

/**
 * How long the game survives with nothing mounted.
 *
 * Release policy — keep on a hop or a load, free at once for another engine:
 *
 * - A hop between surfaces releases and re-acquires within one React commit,
 *   so any grace keeps the engine across it.
 * - The farm also unmounts while GameWrapper shows a loading screen (a visit,
 *   the return home, a session reload). Those come back to the farm, so the
 *   grace covers a slow load: the return reuses the warm engine instead of a
 *   full cold boot (every texture, atlas page and FX target again).
 * - Routes that run their own Phaser game (the world, the giveaway) call
 *   releaseFarmEngineNow() before creating it, so two engines never hold GPU
 *   memory side by side.
 *
 * The cost is a farm engine resident, with no scene, for up to this long
 * after leaving for a plain DOM page.
 */
const RELEASE_GRACE_MS = 10_000;

/**
 * Power state behind the pacer's idle rates: the player's "animations off"
 * setting is a low-power mode, and a laptop on battery idles slower. Module
 * scope, like the engine; applied to whichever host is current.
 */
const power = {
  animationsOff: false,
  onBattery: false,
  gpuOff: !getGpuAccelerationSetting(),
};
let batteryWatched = false;

function applyPower() {
  // GPU acceleration off: frames are drawn on the CPU. Its idle rates are
  // already below battery's, and its cap holds under animations off too.
  const profile = power.animationsOff
    ? LOW_POWER
    : power.gpuOff
      ? SOFTWARE_POWER
      : power.onBattery
        ? BATTERY_POWER
        : NORMAL_POWER;
  host?.pacer.setPowerProfile(
    power.gpuOff ? { ...profile, capMs: SOFTWARE_POWER.capMs } : profile,
  );
}

/** [Settings > Animations] off: the world idles at low power. */
export function setAnimationsOff(off: boolean) {
  if (power.animationsOff === off) return;
  power.animationsOff = off;
  applyPower();
}

/**
 * [Settings > GPU acceleration] off: cap and slow the frame rate at once.
 * The canvas resolution is fixed per session, so the 1x canvas follows on
 * the next load [rendering.ts].
 */
export function setGpuAccelerationOff(off: boolean) {
  if (power.gpuOff === off) return;
  power.gpuOff = off;
  applyPower();
}

type BatteryManager = EventTarget & { charging: boolean };

/** Chromium only; elsewhere the profile stays normal. */
function watchBattery() {
  if (batteryWatched) return;
  batteryWatched = true;
  const nav = navigator as Navigator & {
    getBattery?: () => Promise<BatteryManager>;
  };
  nav
    .getBattery?.()
    .then((battery) => {
      const update = () => {
        power.onBattery = !battery.charging;
        applyPower();
      };
      battery.addEventListener("chargingchange", update);
      update();
    })
    .catch(() => undefined);
}

type Host = {
  game: Phaser.Game;
  /** Fit the canvas to the window now (no-op when the size is unchanged). */
  onResize: () => void;
  stopResizeWatch: () => void;
  pacer: FramePacer;
  stopModalWatch: () => void;
  /** Each running scene's activity- and motion-source removal, by scene key. */
  sceneActivity: Map<string, () => void>;
  /** Why the game is paused; it runs only while this is empty. */
  pauseReasons: Set<PauseReason>;
  releaseTimer: ReturnType<typeof setTimeout> | undefined;
  /** Scenes this host has run, to tell a warm engine from a cold one. */
  scenesStarted: number;
};

/**
 * Why the engine may be paused. Each holder adds and removes only its own
 * reason, so one resuming never un-pauses the game under another.
 */
export type PauseReason = "hidden" | "route" | "machine" | "released";

let host: Host | undefined;
let sceneSerial = 0;

type DevHooks = { __farmGame?: Phaser.Game; __farmScene?: Phaser.Scene };

/**
 * Whether to expose the engine on `window` for the parity/perf harness
 * (docs/phaser-farm-migration/scripts). Always in dev; in a production build
 * only with `localStorage["phaserFarm.hooks"]` set — React's dev build costs
 * several times the frame budget on its own, so anything about smoothness
 * has to be measured against a real bundle.
 */
export const devHooksEnabled = (): boolean => {
  if (import.meta.env.DEV) return true;
  try {
    return !!localStorage.getItem("phaserFarm.hooks");
  } catch {
    return false;
  }
};

/** How long the window size must hold still before the canvas follows. */
const RESIZE_SETTLE_MS = 150;

const canvasSize = () => ({
  width: Math.round(window.innerWidth * DPR),
  height: Math.round(window.innerHeight * DPR),
});

function createHost(parent: HTMLElement): Host {
  // Backing store at physical resolution, squeezed back via zoom — see
  // core/rendering.ts for why. pixelArt must be explicitly false: it defaults
  // to true whenever scale.zoom !== 1 and force-disables antialiasing.
  // NEAREST is opted into per texture in core/assets.ts.
  const game = new Phaser.Game({
    // [Settings > GPU acceleration] off (the default on software-rendered
    // WebGL): Canvas 2D. Emulated WebGL rasterises every frame on the CPU at
    // several times Canvas's cost. Canvas has no shader pipelines, so the
    // hover glow, colour filters and hit flash drop out there [hoverGlow.ts,
    // colorFilter.ts]. The same snapshot as the canvas resolution [DPR].
    type: GPU_ACCELERATION ? Phaser.AUTO : Phaser.CANVAS,
    parent,
    // No preFX: its render-target pool is sized by the canvas short side
    // (75 targets on a phone, 171 on a desktop) and nothing needs it — the
    // collectible colour filters are a plain pipeline (core/colorFilter.ts).
    // Phaser reads this flag from the root config, not from `render`.
    disablePreFX: true,
    render: {
      pixelArt: false,
      antialias: true,
      // No MSAA anywhere. The canvas is at device resolution, sprite
      // texels are NEAREST-sampled (MSAA never touches them) and Phaser's
      // own render targets are single-sampled; MSAA only softened quad
      // edges on the default framebuffer. On a 2880x1800 desktop canvas the
      // 4x colour and depth-stencil buffers it needs are ~145 MB.
      antialiasGL: false,
      roundPixels: true,
      // Phaser picks its single-texture "mobile" pipeline on phones: one draw
      // call per texture change, ~530 a frame on a full farm. The batching
      // pipeline with 8 texture units takes that to ~90 with an identical
      // picture; 8 rather than 16 keeps the shader light for older mobile
      // GPUs. Desktop keeps every unit the device has.
      autoMobilePipeline: false,
      maxTextures: IS_COARSE_POINTER ? 8 : -1,
    },
    loader: {
      // Boot is ~200 tiny image requests (median 21x21px), so it is bound by
      // round trips, not bytes: the time is (requests / parallel) x latency.
      // At 150ms latency a cap of 8 took 4.5s to fill the farm in; the whole
      // set is 14MB of texture memory and ~20ms of GPU upload, so there is no
      // decode spike to trickle. (The earlier mobile cap of 8 dated from
      // multi-megabyte animation strips, which the converter now refuses.)
      maxParallelDownloads: IS_COARSE_POINTER ? 32 : 64,
    },
    // CRITICAL: Phaser defaults to ALSO listening at window level, so clicks
    // on the HUD and modals would pan the camera and click plots through the
    // UI. Listen on the canvas only.
    input: {
      windowEvents: false,
    },
    scale: {
      mode: Phaser.Scale.NONE,
      ...canvasSize(),
      zoom: 1 / DPR,
    },
    scene: [],
    audio: { noAudio: true }, // sounds play via Howler (core/sounds.ts)
  });
  // Before boot: the loop binds game.step when it starts.
  const pacer = installFramePacer(game);
  // Any Modal primitive (HUD modals: inventory, codex, settings...) dims the
  // world behind it; farm-launched modals also come in via setModalCovering.
  const applyModalFloor = (count: number) =>
    pacer.setFloor("hudModal", count > 0 ? MODAL_STEP_MS : undefined);
  applyModalFloor(openModals.get());
  const stopModalWatch = openModals.subscribe(applyModalFloor);

  // With canvas-only input, a drag released over a DOM element would lose its
  // pointerup and leave the camera panning. Capture the pointer on the canvas
  // for the duration of each press so the release always lands.
  game.events.once(Phaser.Core.Events.READY, () => {
    // When the buffer is smaller than the screen (phones, low-power
    // desktops, the pixel budget, or a browser zoom changed mid-session) the
    // compositor upscales it; nearest keeps every texel crisp where the
    // default bilinear blurred the whole farm [rendering.ts].
    game.canvas.style.imageRendering = "pixelated";
    // Phaser leaves touch-action alone. Fingers are covered by its
    // touchstart preventDefault, but a pen may fire no touch events, so the
    // browser took a pen drag as a native pan and cancelled the pointer.
    // The farm handles every gesture itself.
    game.canvas.style.touchAction = "none";
    game.canvas.addEventListener("pointerdown", (event) => {
      game.canvas.setPointerCapture(event.pointerId);
    });
    // Phaser hears pens only as mice or fingers, and a pen display sends
    // neither during a drag: feed it the pen's pointer events (penInput.ts).
    installPenInput(game.canvas);
    keepCustomCursor(game);
    installTouchCompatMouse(game.canvas);
    trimUnusedRenderTargets(game);
  });

  // Phaser's own hidden handling only shifts its clock: the loop keeps
  // stepping and drawing wherever rAF survives a hidden document (webviews,
  // in-app browsers). Pause properly; a pending destroy still runs.
  const pauseReasons = new Set<PauseReason>();
  game.events.on(Phaser.Core.Events.HIDDEN, () =>
    setPaused(game, pauseReasons, "hidden", true),
  );
  game.events.on(Phaser.Core.Events.VISIBLE, () =>
    setPaused(game, pauseReasons, "hidden", false),
  );
  // Created in a background tab: no HIDDEN will come until it is shown and
  // hidden again. Phaser creates scenes inside step, so the farm finishes
  // booting when the tab is first shown.
  if (document.hidden) setPaused(game, pauseReasons, "hidden", true);

  // Resizing deletes and re-creates every canvas-sized render target and the
  // drawing buffer, so only do it when the size really changed (every warm
  // hop calls this too). A window drag, or a phone's URL bar and keyboard,
  // fire `resize` many times a second: the canvas follows once the size has
  // held still for RESIZE_SETTLE_MS.
  let resizeTimer: ReturnType<typeof setTimeout> | undefined;
  const applySize = () => {
    resizeTimer = undefined;
    const { width, height } = canvasSize();
    if (game.scale.width === width && game.scale.height === height) {
      // Only the canvas's page position may have moved (a new parent on a
      // surface hop): refresh it for input.
      game.scale.updateBounds();
      return;
    }
    game.scale.resize(width, height);
  };
  const onWindowResize = () => {
    if (resizeTimer !== undefined) clearTimeout(resizeTimer);
    resizeTimer = setTimeout(applySize, RESIZE_SETTLE_MS);
  };
  const onResize = () => {
    if (resizeTimer !== undefined) clearTimeout(resizeTimer);
    applySize();
  };
  window.addEventListener("resize", onWindowResize);
  const stopResizeWatch = () => {
    window.removeEventListener("resize", onWindowResize);
    if (resizeTimer !== undefined) clearTimeout(resizeTimer);
  };

  return {
    game,
    onResize,
    stopResizeWatch,
    pacer,
    stopModalWatch,
    sceneActivity: new Map(),
    pauseReasons,
    releaseTimer: undefined,
    scenesStarted: 0,
  };
}

function setPaused(
  game: Phaser.Game,
  reasons: Set<PauseReason>,
  reason: PauseReason,
  paused: boolean,
) {
  if (paused) reasons.add(reason);
  else reasons.delete(reason);
  // Game.pause keeps rAF ticking at ~no cost and the canvas on its last
  // frame; unlike loop.sleep it still processes a pending destroy.
  if (reasons.size > 0) game.pause();
  else game.resume();
}

/** Cursors the custom-cursor stylesheet draws with its own pointer art. */
const CUSTOM_CURSOR_COVERS = new Set([
  "pointer",
  "grab",
  "grabbing",
  // [styles.css] .cursor-not-allowed and the root arrow use the same art.
  "not-allowed",
  "default",
]);

/**
 * Keep the pixel-art cursor [styles.css .custom-cursor] over the world.
 *
 * Interactive objects (`useHandCursor`) make Phaser write `cursor: pointer`
 * onto the canvas's inline style, which beats the stylesheet, so hovering
 * anything in the world swapped the pixel cursor for the system hand. The
 * DOM farm shows the same pointer art over clickable things, so while the
 * custom cursor is on Phaser leaves the canvas alone and it inherits the
 * stylesheet's cursor, pressed frame included. With the setting off the
 * system hand shows, as before.
 */
function keepCustomCursor(game: Phaser.Game) {
  const manager = game.input as Phaser.Input.InputManager & {
    setCursor(interactiveObject: { cursor?: string | boolean }): void;
  };
  const covered = (cursor: unknown) =>
    document.documentElement.classList.contains("custom-cursor") &&
    typeof cursor === "string" &&
    CUSTOM_CURSOR_COVERS.has(cursor);

  // The landscaping drag's cursor; entities crossed mid-drag must not
  // replace it [MovableComponent keeps cursor-grabbing on the dragged item].
  let dragCursor = "";
  const setCursor = manager.setCursor.bind(manager);
  manager.setCursor = (interactiveObject) => {
    if (dragCursor === "grabbing") return;
    if (covered(interactiveObject.cursor)) {
      // Clear any inline value an earlier write left, so the stylesheet's
      // art shows.
      if (typeof interactiveObject.cursor === "string") {
        game.canvas.style.cursor = "";
      }
      return;
    }
    setCursor(interactiveObject);
  };

  // Landscaping sets "grabbing" while dragging and "default" after. Written
  // inline, "default" pinned the system arrow over the canvas for the rest
  // of the session; an empty value inherits whichever cursor the page uses.
  const setDefaultCursor = manager.setDefaultCursor.bind(manager);
  manager.setDefaultCursor = (cursor: string) => {
    dragCursor = cursor;
    setDefaultCursor(cursor === "default" || covered(cursor) ? "" : cursor);
  };

  // [customCursor.ts] the setting toggles a class on <html>; CSS follows at
  // once, but an inline value written under the old setting would stay.
  const customCursorOn = () =>
    document.documentElement.classList.contains("custom-cursor");
  let wasOn = customCursorOn();
  const observer = new MutationObserver(() => {
    const on = customCursorOn();
    if (on === wasOn) return;
    wasOn = on;
    game.canvas.style.cursor =
      dragCursor === "grabbing" && !covered(dragCursor) ? dragCursor : "";
  });
  observer.observe(document.documentElement, {
    attributes: true,
    attributeFilter: ["class"],
  });
  game.events.once(Phaser.Core.Events.DESTROY, () => observer.disconnect());
}

/**
 * Destroy the shared game. `now` tears it down synchronously, for a caller
 * about to create another Phaser game: Phaser's own destroy only runs on the
 * loop's next step, so the two contexts would otherwise overlap (forever, if
 * frames are suspended).
 */
function destroyHost(now = false) {
  if (!host) return;
  const { game, stopResizeWatch, pacer, stopModalWatch, releaseTimer } = host;
  host = undefined;
  if (releaseTimer !== undefined) clearTimeout(releaseTimer);
  stopResizeWatch();
  stopModalWatch();
  pacer.dispose();
  // Clear the dev hooks — a stale global pins the destroyed game's memory.
  const hooks = window as DevHooks;
  if (hooks.__farmGame === game) delete hooks.__farmGame;
  delete hooks.__farmScene;
  // Phaser deletes its GL objects but never loses the context, so the
  // context and its drawing buffer live until the detached canvas is
  // collected. Lose it once Phaser's own teardown is done.
  const gl = (game.renderer as { gl?: WebGLRenderingContext } | null)?.gl;
  const loseContext = gl?.getExtension("WEBGL_lose_context");
  game.destroy(true);
  if (now) {
    // runDestroy is what Phaser's step calls for a pending destroy; it also
    // stops the loop, so no later step runs it again.
    (game as Phaser.Game & { runDestroy(): void }).runDestroy();
    loseContext?.loseContext();
    return;
  }
  if (loseContext) {
    game.events.once(Phaser.Core.Events.DESTROY, () =>
      setTimeout(() => loseContext.loseContext(), 0),
    );
  }
}

/**
 * Take the engine for a mount, creating it on first use. The canvas moves
 * into `parent`; React owns that element, so the canvas leaves the document
 * with it on unmount and is re-attached by the next acquire.
 */
export function acquireEngine(parent: HTMLElement): {
  game: Phaser.Game;
  /** True when the engine already existed — its textures are warm. */
  warm: boolean;
} {
  if (!host) {
    host = createHost(parent);
    applyPower();
    watchBattery();
    trackSessionHealth();
    const game = host.game;
    registerEngineDiagnostics(
      (): Record<string, string | number> =>
        host?.game !== game
          ? { engine: "not running" }
          : {
              engine: game.renderer?.type === Phaser.WEBGL ? "webgl" : "canvas",
              canvas: `${game.canvas.width}x${game.canvas.height}`,
              renderScale: DPR,
              // Measured behind the settings modal, so at the modal rate.
              framesPerSecond: host.pacer.stepsPerSecond(),
              powerMode: power.animationsOff
                ? "low (animations off)"
                : power.gpuOff
                  ? "gpu acceleration off"
                  : power.onBattery
                    ? "battery"
                    : "normal",
            },
    );
    if (devHooksEnabled()) (window as DevHooks).__farmGame = host.game;
    return { game: host.game, warm: false };
  }

  if (host.releaseTimer !== undefined) {
    clearTimeout(host.releaseTimer);
    host.releaseTimer = undefined;
  }
  const { game } = host;
  if (game.canvas.parentElement !== parent) {
    parent.appendChild(game.canvas);
    game.scale.parent = parent;
  }
  // The window may have been resized while nothing was mounted.
  host.onResize();
  // A previous mount may have left the world deaf (modal or nested route),
  // or paused under a nested route.
  game.input.enabled = true;
  setPaused(game, host.pauseReasons, "route", false);
  setPaused(game, host.pauseReasons, "machine", false);
  setPaused(game, host.pauseReasons, "released", false);
  return { game, warm: host.scenesStarted > 0 };
}

/**
 * Whether acquiring now would hand back a warm engine (one that has already
 * run a scene) — known before the mount's effect runs, so its first render
 * picks the right cover.
 */
export const isEngineWarm = (): boolean => !!host && host.scenesStarted > 0;

/** Pause or resume the engine for `reason`, independent of other reasons. */
export function setEnginePaused(
  game: Phaser.Game,
  reason: PauseReason,
  paused: boolean,
) {
  if (host?.game !== game) return;
  setPaused(game, host.pauseReasons, reason, paused);
}

/** Give the engine back. It is destroyed if nothing re-acquires it soon. */
export function releaseEngine(game: Phaser.Game) {
  if (!host || host.game !== game) return;
  // Nothing is mounted: stop stepping and drawing for the grace period (a
  // pending destroy still runs while paused). A hop re-acquires within the
  // same commit and resumes.
  setPaused(game, host.pauseReasons, "released", true);
  if (host.releaseTimer !== undefined) clearTimeout(host.releaseTimer);
  host.releaseTimer = setTimeout(() => destroyHost(), RELEASE_GRACE_MS);
}

/**
 * Destroy a released engine now instead of after the grace. For routes that
 * are about to create their own Phaser game. A no-op while a farm surface
 * holds the engine.
 */
export function releaseFarmEngineNow() {
  if (host?.releaseTimer !== undefined) destroyHost(true);
}

/** A scene key unique to this mount: removal is deferred, so keys can't repeat. */
export const nextSceneKey = (surface: string) => `${surface}#${++sceneSerial}`;

type PendingScene = { key: string };

/** A scene that can tell the frame pacer it needs full rate. */
type PacedScene = Phaser.Scene & {
  isBusy?: ActivitySource;
  isCameraMoving?: () => boolean;
};

/**
 * Hold the loop at full rate for a moment: a game-state change about to be
 * drawn (floats, juice, a sprite swap) should not wait for the idle rate.
 */
export function noteEngineActivity(game: Phaser.Game) {
  if (host?.game === game) host.pacer.noteActivity();
}

/**
 * A farm modal (one the world itself opened) covers the world: step at the
 * modal rate until it closes.
 */
export function setModalCovering(game: Phaser.Game, covering: boolean) {
  if (host?.game !== game) return;
  host.pacer.setFloor("farmModal", covering ? MODAL_STEP_MS : undefined);
}

/** Add and start a scene on the shared game. */
export function startScene(game: Phaser.Game, scene: PacedScene) {
  const key = scene.sys.settings.key;
  if (host?.game === game) {
    host.scenesStarted += 1;
    const isBusy = scene.isBusy;
    const isCameraMoving = scene.isCameraMoving;
    const removeActivity = isBusy
      ? host.pacer.addActivitySource(() => isBusy.call(scene))
      : undefined;
    const removeMotion = isCameraMoving
      ? host.pacer.addMotionSource(() => isCameraMoving.call(scene))
      : undefined;
    if (removeActivity || removeMotion) {
      host.sceneActivity.set(key, () => {
        removeActivity?.();
        removeMotion?.();
      });
    }
    host.pacer.noteActivity();
  }
  game.scene.add(key, scene, true);
  if (devHooksEnabled()) (window as DevHooks).__farmScene = scene;
}

/**
 * Dispose, stop and remove a scene. The scene's own teardown (unsubscribing
 * renderers, saving the camera) runs first, while its plugins are alive.
 */
export function stopScene(
  game: Phaser.Game,
  scene: Phaser.Scene & { dispose(): void },
) {
  scene.dispose();
  const key = scene.sys.settings.key;
  if (host?.game === game) {
    host.sceneActivity.get(key)?.();
    host.sceneActivity.delete(key);
  }
  const manager = game.scene as Phaser.Scenes.SceneManager & {
    _pending: PendingScene[];
  };
  if (!manager.isBooted) {
    // Not started yet (unmounted before the game finished booting): pull it
    // from the boot queue, or it would start with nothing to stop it.
    manager._pending = manager._pending.filter((entry) => entry.key !== key);
    return;
  }
  manager.stop(key);
  manager.remove(key);
  const hooks = window as DevHooks;
  if (hooks.__farmScene === scene) delete hooks.__farmScene;
}
