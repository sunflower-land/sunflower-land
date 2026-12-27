import Phaser from "phaser";
import {
  type FramePacer,
  installFramePacer,
} from "features/farmEngine/core/framePacer";

/**
 * The farm's frame pacer [framePacer.ts] on the world game.
 *
 * Phaser's `fps.target` does not cap anything: the world stepped and redrew
 * at the display's refresh rate, 120-240 times a second on fast monitors.
 * The pacer gives it:
 *   - a real 60 fps cap,
 *   - 30 fps (15 after 5 s) while nothing in view moves and nobody touches
 *     anything; scenes report movement through an activity source
 *     [BaseScene.isMovingInView],
 *   - 10 fps while the window is out of focus,
 *   - a full pause while the page is hidden.
 * Skipped frames carry their time into the next step, so animations,
 * tweens and the time-based player interpolation land where they would have.
 */

const pacers = new WeakMap<Phaser.Game, FramePacer>();

/** Install on a new world game, before it boots. Returns the cleanup. */
export function installWorldFramePacer(game: Phaser.Game): () => void {
  const pacer = installFramePacer(game);
  pacers.set(game, pacer);

  // Phaser's own hidden handling only shifts its clock; the loop keeps
  // stepping wherever rAF survives a hidden page (webviews, in-app
  // browsers). Pause properly, as the farm does.
  const onHidden = () => game.pause();
  const onVisible = () => game.resume();
  game.events.on(Phaser.Core.Events.HIDDEN, onHidden);
  game.events.on(Phaser.Core.Events.VISIBLE, onVisible);

  return () => {
    game.events.off(Phaser.Core.Events.HIDDEN, onHidden);
    game.events.off(Phaser.Core.Events.VISIBLE, onVisible);
    pacer.dispose();
    pacers.delete(game);
  };
}

/** The world game's pacer, if it has one (the community games don't). */
export const worldFramePacer = (game: Phaser.Game): FramePacer | undefined =>
  pacers.get(game);
