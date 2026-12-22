import type { Coordinates } from "features/game/expansion/components/MapPlacement";
import Phaser from "phaser";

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

export type AudioProps = {
  sound: Sound;
  distanceThreshold: number;
  coordinates: Coordinates;
  maxVolume: number;
};

export class AudioController {
  // private music: Sound;
  private audio: AudioProps;

  constructor(audio: AudioProps) {
    this.audio = audio;
  }

  setVolumeAndPan(playerX: number, playerY: number): void {
    const distanceToSoundSource = Phaser.Math.Distance.Between(
      playerX,
      playerY,
      this.audio.coordinates.x,
      this.audio.coordinates.y,
    );

    let normalizedSound =
      1 - Math.min(distanceToSoundSource / this.audio.distanceThreshold, 1);
    normalizedSound = Math.max(normalizedSound, 0);

    if ("volume" in this.audio.sound) {
      const volume =
        Phaser.Math.Easing.Sine.In(normalizedSound) * this.audio.maxVolume;
      this.audio.sound.volume = Phaser.Math.Clamp(
        volume,
        0,
        this.audio.maxVolume,
      );
    }

    const panPosition =
      Phaser.Math.Clamp((playerX - this.audio.coordinates.x) / 50, -1, 1) * -1;

    if ("setPan" in this.audio.sound) {
      this.audio.sound.setPan(panPosition);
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
