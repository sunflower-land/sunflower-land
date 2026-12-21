import Phaser from "phaser";
import { repaintBakedTextures } from "./bakedTextures";

/**
 * Destroy a Phaser game and free its WebGL context.
 *
 * Phaser deletes its GL objects but never loses the context, so the context
 * and its drawing buffer live until the detached canvas is collected. Every
 * Edge/Chrome window shares one GPU process, so a run of farm ↔ world hops
 * left dead contexts holding GPU memory beside the player's other tabs.
 *
 * `now` tears the game down synchronously: Phaser's own destroy only runs on
 * the loop's next step, which may never come once its pacer has stopped or
 * another game is about to be created.
 */
export function destroyGameAndContext(game: Phaser.Game, now: boolean) {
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
 * How long the browser gets to hand a lost context back. Phaser restores
 * itself on `webglcontextrestored`; after a GPU process crash the browser
 * may never send it, and the canvas stays black.
 */
const RESTORE_GRACE_MS = 3_000;

let lost = false;
const listeners = new Set<(lost: boolean) => void>();

const setLost = (value: boolean) => {
  if (lost === value) return;
  lost = value;
  listeners.forEach((listener) => listener(lost));
};

/** Whether a game's graphics were lost for good: only a reload brings them back. */
export const graphicsLost = {
  get: () => lost,
  subscribe(listener: (lost: boolean) => void): () => void {
    listeners.add(listener);
    return () => {
      listeners.delete(listener);
    };
  },
};

/**
 * Flag the graphics as lost when the game's WebGL context goes and the
 * browser doesn't restore it within RESTORE_GRACE_MS. Our own teardown loses
 * the context on purpose after DESTROY, when this has already stopped.
 *
 * When it does come back, draw the canvas-made textures again: the browser
 * wiped them along with the context [bakedTextures.ts].
 */
export function watchContextLoss(game: Phaser.Game) {
  game.events.once(Phaser.Core.Events.READY, () => {
    const renderer = game.renderer;
    if (!(renderer instanceof Phaser.Renderer.WebGL.WebGLRenderer)) return;

    let timer: ReturnType<typeof setTimeout> | undefined;
    const clear = () => {
      if (timer !== undefined) clearTimeout(timer);
      timer = undefined;
    };
    let stopRepaint: (() => void) | undefined;
    const onLost = () => {
      clear();
      stopRepaint?.();
      timer = setTimeout(() => setLost(true), RESTORE_GRACE_MS);
    };
    const onRestored = () => {
      clear();
      setLost(false);
      stopRepaint?.();
      stopRepaint = repaintBakedTextures(game);
    };

    renderer.on(Phaser.Renderer.Events.LOSE_WEBGL, onLost);
    renderer.on(Phaser.Renderer.Events.RESTORE_WEBGL, onRestored);
    game.events.once(Phaser.Core.Events.DESTROY, () => {
      clear();
      stopRepaint?.();
      renderer.off(Phaser.Renderer.Events.LOSE_WEBGL, onLost);
      renderer.off(Phaser.Renderer.Events.RESTORE_WEBGL, onRestored);
    });
  });
}
