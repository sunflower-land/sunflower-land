import type Phaser from "phaser";

/**
 * Textures the game draws for itself in a 2D canvas, kept alive across a
 * lost WebGL context.
 *
 * When the browser drops its GPU process (phones do it to an app in the
 * background) it wipes 2D canvases too, `willReadFrequently` ones included.
 * Phaser then restores itself by uploading each texture's source again:
 * loaded images come back, but a canvas uploads blank, so every padded
 * spritesheet, tiled background and all text went missing until a reload.
 * Each canvas is registered with the function that draws it, and they are
 * all drawn again once the context is back.
 */

/** Draws a canvas; `false` when it couldn't, to be tried again. */
type Paint = () => void | false;
type Baked = { context: CanvasRenderingContext2D; paint: Paint };
type BakedData = { baked?: Baked };

/** How often to look for canvases whose own 2D context isn't back yet. */
const RETRY_MS = 250;
const MAX_RETRIES = 40;

/**
 * Draw `context`'s canvas again with `paint` after a context loss. `paint`
 * starts from a cleared canvas with default state, and must only read
 * sources that survive one: loaded images, pixel data, or canvases whose
 * textures were registered earlier.
 */
export function keepPainted(
  texture: Phaser.Textures.Texture | null | undefined,
  context: CanvasRenderingContext2D,
  paint: Paint,
) {
  if (!texture) return;
  (texture.customData as BakedData).baked = { context, paint };
}

/** Browsers without 2D context loss events have no `isContextLost`. */
const isLost = (context: CanvasRenderingContext2D) =>
  context.isContextLost?.() ?? false;

/** Uploading a canvas resets it to smooth sampling: put its own filter back. */
const restoreFilter = (source: Phaser.Textures.TextureSource) =>
  source.setFilter(source.scaleMode);

type Repaint = (context: CanvasRenderingContext2D, draw: Paint) => void;

/** Text and TileSprites draw themselves from a private canvas of their own. */
const repaintObjects = (
  objects: Phaser.GameObjects.GameObject[],
  repaint: Repaint,
) =>
  objects.forEach((object) => {
    if (object.type === "Container") {
      repaintObjects((object as Phaser.GameObjects.Container).list, repaint);
    } else if (object.type === "Text") {
      const text = object as Phaser.GameObjects.Text;
      repaint(text.context, () => {
        text.updateText();
        restoreFilter(text.frame.source);
      });
    } else if (object.type === "TileSprite") {
      // Phaser's typings leave updateTileTexture out.
      const tiled = object as Phaser.GameObjects.TileSprite & {
        updateTileTexture(): void;
      };
      repaint(tiled.fillContext, () => {
        tiled.dirty = true;
        tiled.updateTileTexture();
      });
    }
  });

/**
 * Draw every registered canvas, text and TileSprite again. The 2D contexts come
 * back on their own schedule, so any still lost are retried. Returns a
 * function that stops the retries.
 */
export function repaintBakedTextures(game: Phaser.Game): () => void {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const done = new Set<CanvasRenderingContext2D>();

  const pass = (retriesLeft: number) => {
    timer = undefined;
    let waiting = false;
    const repaint: Repaint = (context, draw) => {
      if (done.has(context)) return;
      if (isLost(context) || draw() === false) waiting = true;
      else done.add(context);
    };

    // In the order they were added, so a texture drawn from another baked
    // one finds its source already painted.
    Object.values(
      game.textures.list as Record<string, Phaser.Textures.Texture>,
    ).forEach((texture) => {
      const baked = (texture.customData as BakedData).baked;
      if (!baked) return;
      repaint(baked.context, () => {
        // Assigning the width clears the pixels and resets the state.
        const { canvas } = baked.context;
        const { width } = canvas;
        canvas.width = width;
        if (baked.paint() === false) return false;
        texture.source.forEach((source) => {
          source.update();
          restoreFilter(source);
        });
      });
    });

    game.scene
      .getScenes(false)
      .forEach((scene) => repaintObjects(scene.children?.list ?? [], repaint));

    if (waiting && retriesLeft > 0) {
      timer = setTimeout(() => pass(retriesLeft - 1), RETRY_MS);
    }
  };
  pass(MAX_RETRIES);

  return () => {
    if (timer !== undefined) clearTimeout(timer);
  };
}
