import React, { createContext, useContext, useEffect } from "react";
import { Howler } from "howler";
import type { Song } from "assets/songs/playlist";
import { useIsAudioMuted } from "lib/utils/hooks/useIsAudioMuted";
import { useIsMusicPaused } from "lib/utils/hooks/useIsMusicPaused";
import {
  getVolumeSetting,
  useAudioVolume,
} from "lib/utils/hooks/useAudioVolume";
import { getMusicDuckGain } from "lib/utils/musicDuck";
import { GESTURE_EVENTS } from "lib/utils/musicPlayer";

// The game's normal music level; the player's music volume scales it
const MUSIC_BASE_VOLUME = 0.15;

// Apply the saved sound effects volume as soon as the game loads
Howler.volume(getVolumeSetting("effects"));

/**
 * iOS ignores an audio element's `volume`, so the music plays through
 * Web Audio, where a gain node sets the volume on every platform. The music
 * gets its own context: Howler suspends its context when no sound effect
 * has played for a while, which would silence the music.
 */
let musicContext: AudioContext | undefined;
const musicGains = new WeakMap<HTMLAudioElement, GainNode>();

const getMusicGain = (player: HTMLAudioElement): GainNode | undefined => {
  const existing = musicGains.get(player);
  if (existing) return existing;

  try {
    musicContext ??= new AudioContext();
    // An element can only be connected once, hence the cache
    const source = musicContext.createMediaElementSource(player);
    const gain = musicContext.createGain();
    // The duck gain dips the music under big sound effects [musicDuck]
    source
      .connect(gain)
      .connect(getMusicDuckGain(musicContext, () => !player.paused));
    musicGains.set(player, gain);

    return gain;
  } catch {
    // No Web Audio: fall back to the element's own volume
    return undefined;
  }
};

// Browsers start an audio context suspended until the player interacts, and
// iOS interrupts it when the app goes to the background
const resumeMusicContext = () => {
  if (musicContext && musicContext.state !== "running") {
    musicContext.resume().catch(() => undefined);
  }
};

export interface AudioControls {
  musicPlayer: React.RefObject<HTMLAudioElement | null>;
  /** None with every song turned off. */
  song?: Song;
  handlePreviousSong: () => void;
  handleNextSong: () => void;
}

const AudioControlsContext = createContext<AudioControls | null>(null);

export const AudioControlsProvider: React.FC<
  AudioControls & { children: React.ReactNode }
> = ({ children, ...controls }) => {
  const { musicPlayer } = controls;
  const { isAudioMuted } = useIsAudioMuted();
  const { isMusicPaused } = useIsMusicPaused();
  const { volume: musicVolume } = useAudioVolume("music");
  const { volume: effectsVolume } = useAudioVolume("effects");

  useEffect(() => {
    Howler.mute(isAudioMuted);
  }, [isAudioMuted]);

  useEffect(() => {
    Howler.volume(effectsVolume);
  }, [effectsVolume]);

  useEffect(() => {
    const player = musicPlayer.current;
    if (!player) return;

    const volume = MUSIC_BASE_VOLUME * musicVolume;
    const gain = getMusicGain(player);

    if (gain) {
      gain.gain.value = volume;
      // Modifying HTMLAudioElement properties is necessary for audio control
      // oxlint-disable-next-line react-hooks/immutability
      player.volume = 1;
    } else {
      player.volume = volume;
    }
  }, [musicVolume, musicPlayer]);

  useEffect(() => {
    GESTURE_EVENTS.forEach((event) =>
      document.addEventListener(event, resumeMusicContext, { capture: true }),
    );

    return () => {
      GESTURE_EVENTS.forEach((event) =>
        document.removeEventListener(event, resumeMusicContext, {
          capture: true,
        }),
      );
    };
  }, []);

  useEffect(() => {
    const player = musicPlayer.current;
    if (!player) return;

    if (isMusicPaused) {
      player.pause();
    } else {
      player.play().catch(() => undefined);
      // Modifying HTMLAudioElement properties is necessary for audio control
      // oxlint-disable-next-line react-hooks/immutability
      player.muted = false;
    }
  }, [isMusicPaused, musicPlayer]);

  useEffect(() => {
    // https://developer.mozilla.org/en-US/docs/Web/API/Document/visibilitychange_event
    const handleVisibilityChange = () => {
      const player = musicPlayer.current;
      if (!player) return;

      if (document.visibilityState === "visible") {
        resumeMusicContext();
        if (!isMusicPaused) {
          player.play().catch(() => undefined);
          player.muted = false;
        }
        Howler.mute(isAudioMuted);
      } else {
        player.pause();
        Howler.mute(true);
      }
    };

    document.addEventListener("visibilitychange", handleVisibilityChange);

    return () => {
      document.removeEventListener("visibilitychange", handleVisibilityChange);
    };
  }, [isMusicPaused, isAudioMuted, musicPlayer]);

  return (
    <AudioControlsContext.Provider value={controls}>
      {children}
    </AudioControlsContext.Provider>
  );
};

export const useAudioControls = (): AudioControls => {
  const ctx = useContext(AudioControlsContext);
  if (!ctx) {
    throw new Error(
      "useAudioControls must be used within an AudioControlsProvider",
    );
  }
  return ctx;
};
