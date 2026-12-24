import type Phaser from "phaser";

export type Sound =
  | Phaser.Sound.HTML5AudioSound
  | Phaser.Sound.WebAudioSound
  | Phaser.Sound.NoAudioSound;

// The wooden floor file is the louder recording of the two.
const WALK_VOLUME = 0.09;
const WOOD_WALK_VOLUME = 0.045;

export class WalkAudioController {
  // private music: Sound;
  private walkSound: Sound;

  constructor(walkSound: Sound) {
    // this.music = music;
    this.walkSound = walkSound;
  }

  handleWalkSound(isWalking: boolean): void {
    if (isWalking) {
      if (!this.walkSound.isPlaying) {
        this.walkSound.play({
          loop: true,
          volume:
            this.walkSound.key === "wood_footstep"
              ? WOOD_WALK_VOLUME
              : WALK_VOLUME,
        });
      }
    } else {
      if (this.walkSound.isPlaying) {
        this.walkSound.stop();
      }
    }
  }
}

/**
 * Whether a preloaded sound made it into the cache. A browser that can't
 * decode the file, or a file that isn't served, leaves the key out, and
 * Phaser throws on a key it doesn't have.
 */
export const hasSceneSound = (scene: Phaser.Scene, key: string) =>
  scene.cache.audio.exists(key);

/** Plays a preloaded sound if it loaded, and does nothing otherwise. */
export const playSceneSound = (
  scene: Phaser.Scene,
  key: string,
  config?: Phaser.Types.Sound.SoundConfig,
) => {
  if (hasSceneSound(scene, key)) scene.sound.play(key, config);
};
