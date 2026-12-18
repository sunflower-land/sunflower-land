import Phaser from "phaser";
import type { MachineInterpreter } from "features/game/lib/gameMachine";
import { EventBannerController } from "features/farmEngine/eventBanners/EventBannerController";
import { getShowAnimationsSetting } from "features/farming/hud/lib/animations";
import { worldFramePacer } from "./worldFramePacer";

/**
 * The farm's live event banners [EventBannerController.ts] over the world.
 * They belong to the game rather than to one of its scenes, so a banner
 * plays on while the player walks from the plaza to the beach.
 */
export function installWorldEventBanners(
  game: Phaser.Game,
  gameService: MachineInterpreter,
): () => void {
  const banners = new EventBannerController({
    game,
    getState: () => gameService.getSnapshot(),
    // A place to walk about in, not the preloader.
    isShown: () =>
      game.scene.getScenes(true).some((scene) => "playerEntities" in scene),
    showAnimations: getShowAnimationsSetting,
  });

  const onStep = (_time: number, delta: number) => banners.update(delta);
  game.events.on(Phaser.Core.Events.STEP, onStep);
  const stopPacing = worldFramePacer(game)?.addActivitySource(
    () => banners.playing,
  );

  return () => {
    game.events.off(Phaser.Core.Events.STEP, onStep);
    stopPacing?.();
    banners.destroy();
  };
}
