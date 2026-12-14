import Phaser from "phaser";
import { OutfitLedger } from "./outfitLedger";
import { CROWD_BUDGETS, type CrowdBudget, crowdPlatform } from "./crowdDetail";

/**
 * Loads and frees Bumpkin outfit sheets for one game [outfitLedger.ts].
 *
 * Each outfit's base sheet (its texture key is the outfit's token) is
 * loaded through one queue: nearest Bumpkins first, a few at a time, and
 * only for Bumpkins still waiting for it. Every Bumpkin that wears an
 * outfit holds it; an outfit nobody wears is removed, with its other
 * sheets and its animations, after a grace period, or sooner when others
 * are waiting at the cap.
 */

/** Sheets that belong to an outfit, by suffix on its key [BumpkinContainer]. */
export const OUTFIT_SHEET_SUFFIXES = ["", "-2", "-3", "-4", "-5"];

/** How long an outfit nobody wears stays loaded. */
const GRACE_MS = 30_000;

/** Failed loads are tried again this many times, this far apart. */
const RETRIES = 2;
const RETRY_DELAY_MS = 3_000;

/** How often unused outfits are checked for removal. */
const COLLECT_INTERVAL_MS = 1_000;

export type SheetWaiter = {
  scene: Phaser.Scene;
  /** Lower loads sooner; read whenever the queue moves. */
  priority: () => number;
  /** Ahead of the queue and outside the cap (the local player, NPCs). */
  force: boolean;
  onReady: () => void;
};

class OutfitSheets {
  public readonly budget: CrowdBudget;
  private ledger: OutfitLedger;
  private waiters = new Map<string, Set<SheetWaiter>>();
  private urls = new Map<string, string>();
  private failures = new Map<string, number>();
  private loadingIn = new Map<string, Phaser.Scene>();
  private watchedScenes = new WeakSet<Phaser.Scene>();
  private lastCollectAt = 0;

  constructor(private game: Phaser.Game) {
    this.budget = CROWD_BUDGETS[crowdPlatform(readViewport())];
    this.ledger = new OutfitLedger({
      graceMs: GRACE_MS,
      cap: this.budget.outfits,
      concurrency: this.budget.loadConcurrency,
    });

    game.events.on(Phaser.Core.Events.POST_STEP, this.onStep, this);
    game.events.once(Phaser.Core.Events.DESTROY, () =>
      game.events.off(Phaser.Core.Events.POST_STEP, this.onStep, this),
    );
  }

  public acquire(key: string) {
    this.ledger.acquire(key);
  }

  public release(key: string) {
    this.ledger.release(key, performance.now());
  }

  public isLoaded(key: string) {
    return this.game.textures.exists(key);
  }

  /**
   * Run `waiter.onReady` once the sheet at `url` is loaded as `key`: now if
   * it already is, else when the queue gets to it. The key must be held
   * [acquire]. Returns a function that stops waiting.
   */
  public load(key: string, url: string, waiter: SheetWaiter): () => void {
    if (this.game.textures.exists(key)) {
      this.ledger.loaded(key, performance.now());
      waiter.onReady();
      return () => undefined;
    }

    this.urls.set(key, url);
    let waiting = this.waiters.get(key);
    if (!waiting) {
      waiting = new Set();
      this.waiters.set(key, waiting);
    }
    waiting.add(waiter);
    this.ledger.request(key, waiter.priority(), { force: waiter.force });
    // A roster brings many arrivals at once: queue them all, then start
    // the nearest in one pass
    this.schedulePump();

    return () => {
      const set = this.waiters.get(key);
      set?.delete(waiter);
      if (set?.size === 0) {
        this.waiters.delete(key);
        this.forgetIfUnwanted(key);
      }
    };
  }

  private pumpScheduled = false;

  private schedulePump() {
    if (this.pumpScheduled) return;
    this.pumpScheduled = true;
    queueMicrotask(() => {
      this.pumpScheduled = false;
      this.pump();
    });
  }

  /**
   * Nobody waits for a sheet that isn't loaded or loading: drop its url and
   * failure count, so a later visit starts afresh (and a pending retry
   * finds no one to load it for).
   */
  private forgetIfUnwanted(key: string) {
    if (
      this.waiters.has(key) ||
      this.loadingIn.has(key) ||
      this.game.textures.exists(key)
    ) {
      return;
    }
    this.urls.delete(key);
    this.failures.delete(key);
  }

  /** Start what the queue allows, nearest first. */
  public pump() {
    this.reprioritise();

    // An outfit with no scene to load it in yet (its scene is still
    // starting, or asleep) keeps its place in the queue.
    this.ledger
      .nextLoads((key) => !!this.liveWaiter(key) && this.urls.has(key))
      .forEach((key) => {
        const waiter = this.liveWaiter(key);
        const url = this.urls.get(key);
        if (!waiter || !url) {
          this.ledger.failed(key);
          return;
        }
        this.startLoad(key, url, waiter.scene);
      });
  }

  private onStep() {
    const now = performance.now();
    if (now - this.lastCollectAt < COLLECT_INTERVAL_MS) return;
    this.lastCollectAt = now;

    this.pump();
    this.collect(now);
  }

  private collect(now: number) {
    const freed = this.ledger.collect(now);
    if (freed.length === 0) return;

    freed.forEach((key) => this.free(key));
    // Room was made for waiting outfits
    this.pump();
  }

  /** Remove an outfit's sheets and animations. */
  private free(key: string) {
    const prefix = `${key}-bumpkin-`;
    const animations = this.game.anims as unknown as {
      anims: Phaser.Structs.Map<string, Phaser.Animations.Animation>;
    };
    animations.anims.keys().forEach((animKey) => {
      if (animKey.startsWith(prefix)) this.game.anims.remove(animKey);
    });

    OUTFIT_SHEET_SUFFIXES.forEach((suffix) => {
      if (this.game.textures.exists(key + suffix)) {
        this.game.textures.remove(key + suffix);
      }
    });
    this.urls.delete(key);
    this.failures.delete(key);
  }

  private reprioritise() {
    this.waiters.forEach((waiters, key) => {
      let priority = Infinity;
      waiters.forEach((waiter) => {
        if (!isLive(waiter.scene)) return;
        priority = Math.min(priority, waiter.priority());
      });
      if (priority !== Infinity) this.ledger.setPriority(key, priority);
    });
  }

  private liveWaiter(key: string) {
    const waiters = this.waiters.get(key);
    if (!waiters) return undefined;
    for (const waiter of waiters) {
      if (isLive(waiter.scene)) return waiter;
    }
    return undefined;
  }

  private startLoad(key: string, url: string, scene: Phaser.Scene) {
    this.loadingIn.set(key, scene);
    this.watchScene(scene);

    const loader = scene.load;
    const event = `filecomplete-spritesheet-${key}`;

    const onComplete = () => {
      stop();
      this.loadingIn.delete(key);
      this.failures.delete(key);
      this.ledger.loaded(key, performance.now());

      const waiters = this.waiters.get(key);
      this.waiters.delete(key);
      waiters?.forEach((waiter) => waiter.onReady());
      this.pump();
    };

    const onError = (file: Phaser.Loader.File) => {
      if (file.key !== key) return;
      stop();
      this.loadingIn.delete(key);
      this.ledger.failed(key);

      const failures = (this.failures.get(key) ?? 0) + 1;
      this.failures.set(key, failures);
      if (failures <= RETRIES) {
        setTimeout(() => this.retry(key), RETRY_DELAY_MS);
      }
      this.forgetIfUnwanted(key);
      this.pump();
    };

    const stop = () => {
      loader.off(event, onComplete);
      loader.off(Phaser.Loader.Events.FILE_LOAD_ERROR, onError);
    };

    loader.once(event, onComplete);
    loader.on(Phaser.Loader.Events.FILE_LOAD_ERROR, onError);
    loader.spritesheet(key, url, { frameWidth: 96, frameHeight: 64 });
    loader.start();
  }

  private retry(key: string) {
    const waiter = this.liveWaiter(key);
    if (!waiter || this.game.textures.exists(key)) return;

    this.ledger.request(key, waiter.priority(), { force: waiter.force });
    this.pump();
  }

  /** A scene's loader drops its files at shutdown: those loads failed. */
  private watchScene(scene: Phaser.Scene) {
    if (this.watchedScenes.has(scene)) return;
    this.watchedScenes.add(scene);

    scene.events.on(Phaser.Scenes.Events.SHUTDOWN, () => {
      this.loadingIn.forEach((loadingScene, key) => {
        if (loadingScene !== scene) return;
        this.loadingIn.delete(key);
        if (this.game.textures.exists(key)) {
          this.ledger.loaded(key, performance.now());
        } else {
          this.ledger.failed(key);
        }
      });
    });
  }
}

/**
 * A scene that can load now: running, or in its create() (a Bumpkin made
 * there asks for its outfit before the scene is running).
 */
function isLive(scene: Phaser.Scene) {
  const status = scene.sys.settings.status;
  return status === Phaser.Scenes.CREATING || status === Phaser.Scenes.RUNNING;
}

function readViewport() {
  const coarsePointer =
    typeof window.matchMedia === "function" &&
    window.matchMedia("(pointer: coarse)").matches;
  return { cssWidth: window.innerWidth, coarsePointer };
}

const sheetsByGame = new WeakMap<Phaser.Game, OutfitSheets>();

/** The game's outfit sheets. */
export function outfitSheets(game: Phaser.Game): OutfitSheets {
  let sheets = sheetsByGame.get(game);
  if (!sheets) {
    sheets = new OutfitSheets(game);
    sheetsByGame.set(game, sheets);
  }
  return sheets;
}

export type { OutfitSheets };
