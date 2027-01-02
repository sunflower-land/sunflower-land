import type Phaser from "phaser";
import { VARIATION, variedRate, variedVolume } from "lib/utils/soundVariation";

export type Sound =
  | Phaser.Sound.HTML5AudioSound
  | Phaser.Sound.WebAudioSound
  | Phaser.Sound.NoAudioSound;

// The wooden floor file is the louder recording of the two.
const WALK_VOLUME = 0.09;
const WOOD_WALK_VOLUME = 0.02;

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
        const volume =
          this.walkSound.key === "wood_footstep"
            ? WOOD_WALK_VOLUME
            : WALK_VOLUME;

        // The loop always starts on the same step, so each walk gets its own
        // pace and level: short walks would otherwise all sound the same
        this.walkSound.play({
          loop: true,
          rate: variedRate(VARIATION.tap.cents),
          volume: variedVolume(volume, VARIATION.tap.gainJitter),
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

/**
 * Plays a preloaded sound if it loaded, and does nothing otherwise. Like every
 * other sound effect, each play varies a little in pitch and level.
 */
export const playSceneSound = (
  scene: Phaser.Scene,
  key: string,
  { volume }: { volume: number },
) => {
  if (!hasSceneSound(scene, key)) return;

  // The reveal is a chime; the digging and drilling are noises
  const { cents, gainJitter } =
    key === "reveal" ? VARIATION.tonal : VARIATION.work;
  scene.sound.play(key, {
    rate: variedRate(cents),
    volume: variedVolume(volume, gainJitter),
  });
};
