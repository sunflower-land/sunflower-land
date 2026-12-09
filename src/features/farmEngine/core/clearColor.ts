import Phaser from "phaser";

/**
 * Paint the area outside everything with the renderer's clear instead of
 * the camera's background fill. The camera background is a blended
 * full-canvas quad drawn every frame; the clear happens anyway and costs no
 * fill. The renderer reads the game config's Color each frame, so it is
 * updated in place.
 */
export function setClearColor(scene: Phaser.Scene, colour: string | number) {
  const value = Phaser.Display.Color.ValueToColor(colour);
  const clear = scene.game.config.backgroundColor;
  clear.setTo(value.red, value.green, value.blue, 255);
  scene.cameras.main.setBackgroundColor("rgba(0,0,0,0)");
}
